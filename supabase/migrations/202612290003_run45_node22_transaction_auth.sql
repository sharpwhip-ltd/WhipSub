-- WhipSub isolated Node.js 22 transaction-auth persistence.
-- This migration is for review and local CI only; do not apply to production.

alter table public.customer_transaction_credentials
  add column if not exists webauthn_transports text[] not null default '{}',
  add column if not exists webauthn_device_type text,
  add column if not exists webauthn_backed_up boolean not null default false;

create table public.customer_webauthn_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  purpose text not null check (purpose in ('registration','transaction')),
  challenge text not null check (length(trim(challenge)) >= 32),
  transaction_challenge_id uuid references public.customer_confirmation_challenges(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  constraint customer_webauthn_challenge_expiry check (expires_at > created_at),
  constraint customer_webauthn_challenge_context check (
    (purpose = 'registration' and transaction_challenge_id is null)
    or (purpose = 'transaction' and transaction_challenge_id is not null)
  )
);

create index customer_webauthn_challenges_user_expiry_idx
  on public.customer_webauthn_challenges(user_id, expires_at)
  where consumed_at is null;

create table public.customer_transaction_auth_limits (
  user_id uuid not null references auth.users(id) on delete cascade,
  purpose text not null check (purpose in ('pin-enrol','pin-verify','passkey-register','passkey-verify','recovery')),
  window_started_at timestamptz not null default now(),
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  locked_until timestamptz,
  updated_at timestamptz not null default now(),
  primary key(user_id, purpose)
);

alter table public.customer_webauthn_challenges enable row level security;
alter table public.customer_transaction_auth_limits enable row level security;
revoke all on public.customer_webauthn_challenges, public.customer_transaction_auth_limits
  from public, anon, authenticated;
grant select, insert, update, delete on public.customer_webauthn_challenges to service_role;
grant select, insert, update, delete on public.customer_transaction_auth_limits to service_role;

create or replace function public.record_customer_transaction_auth_failure(
  p_user_id uuid,
  p_purpose text
)
returns table(failed_attempts integer, locked_until timestamptz)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if p_user_id is null or p_purpose not in
    ('pin-enrol','pin-verify','passkey-register','passkey-verify','recovery') then
    raise exception 'Invalid authentication limit request';
  end if;

  insert into public.customer_transaction_auth_limits
    (user_id, purpose, window_started_at, failed_attempts, locked_until, updated_at)
  values (p_user_id, p_purpose, now(), 1, null, now())
  on conflict (user_id, purpose) do update set
    window_started_at = case
      when public.customer_transaction_auth_limits.window_started_at <= now() - interval '15 minutes'
      then now()
      else public.customer_transaction_auth_limits.window_started_at
    end,
    failed_attempts = case
      when public.customer_transaction_auth_limits.window_started_at <= now() - interval '15 minutes'
      then 1
      else public.customer_transaction_auth_limits.failed_attempts + 1
    end,
    locked_until = case
      when public.customer_transaction_auth_limits.window_started_at <= now() - interval '15 minutes'
      then null
      when public.customer_transaction_auth_limits.failed_attempts + 1 >= 5
      then now() + interval '15 minutes'
      else public.customer_transaction_auth_limits.locked_until
    end,
    updated_at = now();

  return query
    select limits.failed_attempts, limits.locked_until
    from public.customer_transaction_auth_limits as limits
    where limits.user_id = p_user_id and limits.purpose = p_purpose;
end;
$$;

create or replace function public.clear_customer_transaction_auth_failures(
  p_user_id uuid,
  p_purpose text
)
returns void
language sql
security definer
set search_path = pg_catalog, public
as $$
  delete from public.customer_transaction_auth_limits
  where user_id = p_user_id and purpose = p_purpose;
$$;

create or replace function public.mark_customer_confirmation_verified(
  p_user_id uuid,
  p_challenge_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare changed integer;
begin
  update public.customer_confirmation_challenges
  set verified_at = now()
  where id = p_challenge_id
    and user_id = p_user_id
    and method in ('pin','passkey')
    and verified_at is null
    and consumed_at is null
    and expires_at > now();
  get diagnostics changed = row_count;
  return changed = 1;
end;
$$;

create or replace function public.complete_customer_webauthn_registration(
  p_user_id uuid,
  p_challenge_id uuid,
  p_credential_id text,
  p_public_key text,
  p_sign_count bigint,
  p_transports text[],
  p_device_type text,
  p_backed_up boolean
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare challenge_row public.customer_webauthn_challenges%rowtype;
begin
  select * into challenge_row
  from public.customer_webauthn_challenges
  where id = p_challenge_id and user_id = p_user_id
    and purpose = 'registration' and consumed_at is null and expires_at > now()
  for update;

  if not found or p_credential_id is null or p_public_key is null
     or p_sign_count < 0 then
    return false;
  end if;

  insert into public.customer_transaction_credentials (
    user_id, method, webauthn_credential_id, webauthn_public_key,
    webauthn_sign_count, webauthn_transports, webauthn_device_type, webauthn_backed_up
  ) values (
    p_user_id, 'passkey', p_credential_id, p_public_key,
    p_sign_count, coalesce(p_transports, '{}'), p_device_type, coalesce(p_backed_up, false)
  );

  update public.customer_webauthn_challenges set consumed_at = now()
  where id = p_challenge_id and consumed_at is null;
  return true;
exception when unique_violation then
  return false;
end;
$$;

create or replace function public.complete_customer_webauthn_authentication(
  p_user_id uuid,
  p_challenge_id uuid,
  p_credential_id text,
  p_new_sign_count bigint
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  challenge_row public.customer_webauthn_challenges%rowtype;
  credential_row public.customer_transaction_credentials%rowtype;
  changed integer;
begin
  select * into challenge_row
  from public.customer_webauthn_challenges
  where id = p_challenge_id and user_id = p_user_id
    and purpose = 'transaction' and consumed_at is null and expires_at > now()
  for update;

  if not found then return false; end if;

  select * into credential_row
  from public.customer_transaction_credentials
  where user_id = p_user_id and method = 'passkey'
    and webauthn_credential_id = p_credential_id and revoked_at is null
  for update;

  if not found or p_new_sign_count < credential_row.webauthn_sign_count
     or (credential_row.webauthn_sign_count > 0 and p_new_sign_count <= credential_row.webauthn_sign_count) then
    return false;
  end if;

  update public.customer_confirmation_challenges
  set verified_at = now()
  where id = challenge_row.transaction_challenge_id
    and user_id = p_user_id and method = 'passkey'
    and verified_at is null and consumed_at is null and expires_at > now();
  get diagnostics changed = row_count;
  if changed <> 1 then return false; end if;

  update public.customer_transaction_credentials
  set webauthn_sign_count = p_new_sign_count, updated_at = now()
  where id = credential_row.id;

  update public.customer_webauthn_challenges
  set consumed_at = now()
  where id = p_challenge_id and consumed_at is null;
  return true;
end;
$$;

revoke all on function public.record_customer_transaction_auth_failure(uuid,text) from public, anon, authenticated;
revoke all on function public.clear_customer_transaction_auth_failures(uuid,text) from public, anon, authenticated;
revoke all on function public.mark_customer_confirmation_verified(uuid,uuid) from public, anon, authenticated;
revoke all on function public.complete_customer_webauthn_registration(uuid,uuid,text,text,bigint,text[],text,boolean) from public, anon, authenticated;
revoke all on function public.complete_customer_webauthn_authentication(uuid,uuid,text,bigint) from public, anon, authenticated;
grant execute on function public.record_customer_transaction_auth_failure(uuid,text) to service_role;
grant execute on function public.clear_customer_transaction_auth_failures(uuid,text) to service_role;
grant execute on function public.mark_customer_confirmation_verified(uuid,uuid) to service_role;
grant execute on function public.complete_customer_webauthn_registration(uuid,uuid,text,text,bigint,text[],text,boolean) to service_role;
grant execute on function public.complete_customer_webauthn_authentication(uuid,uuid,text,bigint) to service_role;

comment on table public.customer_webauthn_challenges is
  'Short-lived, one-use, user-bound WebAuthn registration and transaction challenges.';
comment on table public.customer_transaction_auth_limits is
  'Atomic server-only per-user authentication throttles; never accessible to browser roles.';
comment on function public.complete_customer_webauthn_authentication(uuid,uuid,text,bigint) is
  'Atomically consumes a user-bound WebAuthn challenge, advances the credential counter, and verifies the matching pending transaction challenge.';
