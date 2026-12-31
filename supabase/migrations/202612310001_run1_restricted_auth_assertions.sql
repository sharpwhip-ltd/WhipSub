-- Isolated transaction-auth identity assertion foundation.
-- Runtime is intentionally NOLOGIN until CI/hosting provisions a unique password.
-- The HMAC key must be provisioned out-of-band by a database administrator;
-- it is never embedded in a migration, source file, or runtime-readable table.

create extension if not exists pgcrypto with schema extensions;

do $$
begin
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'transaction_auth_owner') then
    create role transaction_auth_owner nologin noinherit;
  end if;
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'transaction_auth_runtime') then
    create role transaction_auth_runtime nologin noinherit;
  end if;
end
$$;

-- Do not specify NOSUPERUSER here: PostgreSQL requires a superuser even
-- to repeat that attribute in ALTER ROLE. Newly created roles default to it.
alter role transaction_auth_owner
  nologin noinherit nocreatedb nocreaterole noreplication nobypassrls;
alter role transaction_auth_runtime
  nologin noinherit nocreatedb nocreaterole noreplication nobypassrls;

-- SECURITY DEFINER executes as transaction_auth_owner; it needs schema
-- lookup permission for pgcrypto, while the runtime role receives none.
grant usage on schema extensions to transaction_auth_owner;

-- The Supabase migration executor is not necessarily a member of newly
-- created roles. Grant its current migration identity temporary-in-practice
-- membership so it can assign schema ownership; runtime remains NOLOGIN.
do $whipsub$
begin
  execute format('grant transaction_auth_owner to %I', current_user);
end
$whipsub$;

create schema whipsub_private authorization transaction_auth_owner;
revoke all on schema whipsub_private from public, anon, authenticated, service_role;
grant usage on schema whipsub_private to transaction_auth_runtime;

create table whipsub_private.assertion_keys (
  key_id text primary key check (key_id ~ '^[a-zA-Z0-9_-]{1,64}$'),
  secret bytea not null check (octet_length(secret) >= 32),
  active boolean not null default true,
  created_at timestamptz not null default clock_timestamp()
);
alter table whipsub_private.assertion_keys owner to transaction_auth_owner;

create table whipsub_private.consumed_assertions (
  nonce uuid primary key,
  user_id uuid not null,
  operation text not null,
  expires_at timestamptz not null,
  consumed_at timestamptz not null default clock_timestamp()
);
alter table whipsub_private.consumed_assertions owner to transaction_auth_owner;
create index consumed_assertions_expiry_idx
  on whipsub_private.consumed_assertions(expires_at);

revoke all on all tables in schema whipsub_private
  from public, anon, authenticated, service_role, transaction_auth_runtime;
revoke all on all sequences in schema whipsub_private
  from public, anon, authenticated, service_role, transaction_auth_runtime;

create or replace function whipsub_private.verify_identity_assertion(
  p_assertion text,
  p_signature_hex text,
  p_expected_operation text,
  p_expected_payload_hash text
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, whipsub_private, extensions
as $$
declare
  v_claims jsonb;
  v_user_id uuid;
  v_nonce uuid;
  v_operation text;
  v_payload_hash text;
  v_key_id text;
  v_issued_at bigint;
  v_expires_at bigint;
  v_now bigint;
  v_secret bytea;
  v_expected_signature bytea;
  v_supplied_signature bytea;
  v_difference integer := 0;
  v_index integer;
  v_inserted integer;
begin
  if p_assertion is null or length(p_assertion) > 4096
     or p_signature_hex is null or p_signature_hex !~ '^[0-9a-f]{64}$'
     or p_expected_operation is null or p_expected_operation !~ '^[a-z][a-z0-9_.-]{1,63}$'
     or p_expected_payload_hash is null or p_expected_payload_hash !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '28000', message = 'Identity assertion rejected';
  end if;

  begin
    v_claims := p_assertion::jsonb;
    v_user_id := (v_claims->>'sub')::uuid;
    v_nonce := (v_claims->>'jti')::uuid;
    v_operation := v_claims->>'op';
    v_payload_hash := v_claims->>'payload_hash';
    v_key_id := v_claims->>'kid';
    v_issued_at := (v_claims->>'iat')::bigint;
    v_expires_at := (v_claims->>'exp')::bigint;
  exception when others then
    raise exception using errcode = '28000', message = 'Identity assertion rejected';
  end;

  v_now := floor(extract(epoch from clock_timestamp()))::bigint;
  if v_operation <> p_expected_operation
     or v_payload_hash <> p_expected_payload_hash
     or v_issued_at < v_now - 30 or v_issued_at > v_now + 5
     or v_expires_at <= v_now or v_expires_at > v_issued_at + 30
     or v_expires_at <= v_issued_at
     or v_key_id is null or v_key_id !~ '^[a-zA-Z0-9_-]{1,64}$' then
    raise exception using errcode = '28000', message = 'Identity assertion rejected';
  end if;

  select keys.secret into v_secret
  from whipsub_private.assertion_keys as keys
  where keys.key_id = v_key_id and keys.active;

  if v_secret is null then
    raise exception using errcode = '28000', message = 'Identity assertion rejected';
  end if;

  v_expected_signature := extensions.hmac(convert_to(p_assertion, 'UTF8'), v_secret, 'sha256');
  v_supplied_signature := decode(p_signature_hex, 'hex');

  -- Compare every byte even after a mismatch; never return early based on
  -- the first differing byte. This is a fixed-iteration comparison rather
  -- than PostgreSQL's ordinary bytea equality operator.
  for v_index in 0..31 loop
    v_difference := v_difference
      | (get_byte(v_expected_signature, v_index) # get_byte(v_supplied_signature, v_index));
  end loop;
  if v_difference <> 0 then
    raise exception using errcode = '28000', message = 'Identity assertion rejected';
  end if;

  insert into whipsub_private.consumed_assertions(nonce, user_id, operation, expires_at)
  values (v_nonce, v_user_id, v_operation, to_timestamp(v_expires_at))
  on conflict (nonce) do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted <> 1 then
    raise exception using errcode = '28000', message = 'Identity assertion rejected';
  end if;

  return v_user_id;
end;
$$;

alter function whipsub_private.verify_identity_assertion(text,text,text,text)
  owner to transaction_auth_owner;

revoke all on function whipsub_private.verify_identity_assertion(text,text,text,text)
  from public, anon, authenticated, service_role;
grant execute on function whipsub_private.verify_identity_assertion(text,text,text,text)
  to transaction_auth_runtime;

-- The migration executor still has temporary owner membership here, so it
-- can complete owner-only comments and grants before that membership is
-- revoked. No owner-only DDL follows the revoke.
create or replace function whipsub_private.provision_identity_assertion_key(
  p_key_id text,
  p_secret bytea
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, whipsub_private
as $
begin
  if p_key_id is null or p_key_id !~ '^[a-zA-Z0-9_-]{1,64}comment on function whipsub_private.verify_identity_assertion(text,text,text,text) is
  'Verifies an exact signed user/operation/payload assertion, enforces a 30-second lifetime and atomically consumes its nonce. The HMAC key is readable only by the non-login procedure owner.';

-- Ownership assignments and owner-only metadata are complete. Remove the
-- migration executor's temporary membership as the final migration action.
do $whipsub$
begin
  execute format('revoke transaction_auth_owner from %I', current_user);
end
$whipsub$;

     or p_secret is null or octet_length(p_secret) < 32 then
    raise exception using errcode = '22023', message = 'Invalid assertion key material';
  end if;

  insert into whipsub_private.assertion_keys(key_id, secret, active)
  values (p_key_id, p_secret, true)
  on conflict (key_id) do update
    set secret = excluded.secret, active = true;
end;
$;
alter function whipsub_private.provision_identity_assertion_key(text,bytea)
  owner to transaction_auth_owner;
revoke all on function whipsub_private.provision_identity_assertion_key(text,bytea)
  from public, anon, authenticated, service_role, transaction_auth_runtime;
grant execute on function whipsub_private.provision_identity_assertion_key(text,bytea)
  to postgres;
comment on function whipsub_private.provision_identity_assertion_key(text,bytea) is
  'Database-administrator-only key provisioning. The key is never returned and no application or runtime role can execute this function.';

comment on schema whipsub_private is
  'Private transaction-auth identity verification state. Runtime receives no direct table privileges.';
comment on function whipsub_private.verify_identity_assertion(text,text,text,text) is
  'Verifies an exact signed user/operation/payload assertion, enforces a 30-second lifetime and atomically consumes its nonce. The HMAC key is readable only by the non-login procedure owner.';

-- Ownership assignments and owner-only metadata are complete. Remove the
-- migration executor's temporary membership as the final migration action.
do $whipsub$
begin
  execute format('revoke transaction_auth_owner from %I', current_user);
end
$whipsub$;
