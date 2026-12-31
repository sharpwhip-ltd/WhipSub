begin;
create extension if not exists pgtap with schema extensions;
-- Provision a disposable test key through the administrator-only function.
-- The test never receives direct INSERT/UPDATE access to the private key table.
select whipsub_private.provision_identity_assertion_key(
  'run1-test-v1',
  convert_to('run1-test-hmac-secret-with-at-least-32-bytes', 'UTF8')
);

create temporary table assertion_fixture (
  label text primary key,
  assertion text not null,
  signature text not null,
  payload_hash text not null,
  user_id uuid not null
) on commit drop;

with claims as (
  select jsonb_build_object(
    'kid', 'run1-test-v1',
    'sub', 'a2100000-0000-4000-8000-000000000001',
    'op', 'credential.read',
    'payload_hash', repeat('a', 64),
    'iat', floor(extract(epoch from clock_timestamp()))::bigint,
    'exp', floor(extract(epoch from clock_timestamp()))::bigint + 25,
    'jti', 'a2100000-0000-4000-8000-000000000002'
  ) as value
)
insert into assertion_fixture
select 'valid', value::text,
  encode(extensions.hmac(convert_to(value::text, 'UTF8'),
    convert_to('run1-test-hmac-secret-with-at-least-32-bytes', 'UTF8'), 'sha256'), 'hex'),
  repeat('a', 64), 'a2100000-0000-4000-8000-000000000001'::uuid
from claims;

with claims as (
  select jsonb_build_object(
    'kid', 'run1-test-v1',
    'sub', 'a2100000-0000-4000-8000-000000000001',
    'op', 'credential.expired',
    'payload_hash', repeat('c', 64),
    'iat', floor(extract(epoch from clock_timestamp()))::bigint - 90,
    'exp', floor(extract(epoch from clock_timestamp()))::bigint - 60,
    'jti', 'a2100000-0000-4000-8000-000000000003'
  ) as value
)
insert into assertion_fixture
select 'expired', value::text,
  encode(extensions.hmac(convert_to(value::text, 'UTF8'),
    convert_to('run1-test-hmac-secret-with-at-least-32-bytes', 'UTF8'), 'sha256'), 'hex'),
  repeat('c', 64), 'a2100000-0000-4000-8000-000000000001'::uuid
from claims;

grant select on assertion_fixture to transaction_auth_runtime;
set local role transaction_auth_runtime;
do $pgtap_path$
declare
  v_schema text;
begin
  select n.nspname into v_schema
  from pg_catalog.pg_extension e
  join pg_catalog.pg_namespace n on n.oid = e.extnamespace
  where e.extname = 'pgtap';
  if v_schema is null then
    raise exception 'pgTAP extension schema was not found';
  end if;
  perform pg_catalog.set_config('search_path', format('%I,extensions,public', v_schema), true);
end
$pgtap_path$;
select plan(18);


select ok(
  exists(select 1 from pg_roles where rolname='transaction_auth_owner'
    and not rolcanlogin and not rolsuper and not rolbypassrls and not rolinherit),
  'procedure owner is non-login, non-superuser, non-inheriting and has no RLS bypass'
);
select ok(has_schema_privilege('transaction_auth_owner','extensions','USAGE'),
  'non-login procedure owner can resolve pgcrypto in the extensions schema');
select ok(not exists (
    select 1
    from pg_catalog.pg_auth_members as memberships
    join pg_catalog.pg_roles as owner_role on owner_role.oid = memberships.roleid
    join pg_catalog.pg_roles as executor_role on executor_role.oid = memberships.member
    where owner_role.rolname = 'transaction_auth_owner'
      and executor_role.rolname = current_user
  ), 'migration executor has no direct catalog membership in the private procedure owner role');
select ok(
  exists(select 1 from pg_roles where rolname='transaction_auth_runtime'
    and not rolcanlogin and not rolsuper and not rolbypassrls and not rolinherit),
  'runtime role is restricted and remains disabled until credential provisioning'
);
select ok(has_schema_privilege('transaction_auth_runtime','whipsub_private','USAGE')
  and not has_table_privilege('transaction_auth_runtime','whipsub_private.assertion_keys','SELECT')
  and not has_table_privilege('transaction_auth_runtime','whipsub_private.consumed_assertions','SELECT'),
  'runtime can use the private schema but cannot read keys or replay state');
select ok(not has_table_privilege('service_role','whipsub_private.assertion_keys','SELECT,INSERT,UPDATE,DELETE')
  and not has_table_privilege('authenticated','whipsub_private.assertion_keys','SELECT,INSERT,UPDATE,DELETE'),
  'service and browser roles cannot read or provision assertion keys');
select ok(
  has_function_privilege('postgres','whipsub_private.provision_identity_assertion_key(text,bytea)','EXECUTE')
  and not has_function_privilege('service_role','whipsub_private.provision_identity_assertion_key(text,bytea)','EXECUTE')
  and not has_function_privilege('authenticated','whipsub_private.provision_identity_assertion_key(text,bytea)','EXECUTE'),
  'only the database administrator can provision assertion keys'
);
select ok(
  pg_get_functiondef('whipsub_private.verify_identity_assertion(text,text,text,text)'::regprocedure)
    like '%for v_index in 0..31 loop%'
    and pg_get_functiondef('whipsub_private.verify_identity_assertion(text,text,text,text)'::regprocedure)
      like '%get_byte(v_expected_signature, v_index)%'
    and pg_get_functiondef('whipsub_private.verify_identity_assertion(text,text,text,text)'::regprocedure)
      like '%get_byte(v_supplied_signature, v_index)%',
  'signature comparison processes all 32 bytes without early exit'
);
select ok(not has_table_privilege('transaction_auth_runtime','public.customer_transaction_credentials','SELECT,INSERT,UPDATE,DELETE'),
  'runtime has no direct transaction credential table access');
select ok(to_regclass('public.wallets') is null
  or not has_table_privilege('transaction_auth_runtime','public.wallets','SELECT,INSERT,UPDATE,DELETE'),
  'runtime has no direct wallet access');
select ok(to_regclass('public.orders') is null
  or not has_table_privilege('transaction_auth_runtime','public.orders','SELECT,INSERT,UPDATE,DELETE'),
  'runtime has no direct order access');
select ok(has_function_privilege('transaction_auth_runtime',
  'whipsub_private.verify_identity_assertion(text,text,text,text)','EXECUTE')
  and not has_function_privilege('authenticated',
  'whipsub_private.verify_identity_assertion(text,text,text,text)','EXECUTE')
  and not has_function_privilege('service_role',
  'whipsub_private.verify_identity_assertion(text,text,text,text)','EXECUTE'),
  'only the restricted runtime role can execute the assertion verifier');
select throws_ok(
  format('select whipsub_private.verify_identity_assertion(%L,%L,%L,%L)',
    (select assertion from assertion_fixture where label='valid'), repeat('0',64), 'credential.read', repeat('a',64)),
  '28000', 'Identity assertion rejected', 'invalid signature is rejected'
);
select is(
  (select whipsub_private.verify_identity_assertion(assertion,signature,'credential.read',payload_hash)
   from assertion_fixture where label='valid'),
  'a2100000-0000-4000-8000-000000000001'::uuid,
  'valid assertion returns only the signed user identity'
);
select throws_ok(
  format('select whipsub_private.verify_identity_assertion(%L,%L,%L,%L)',
    (select assertion from assertion_fixture where label='expired'),
    (select signature from assertion_fixture where label='expired'),
    'credential.expired', repeat('c',64)),
  '28000', 'Identity assertion rejected', 'expired assertion is rejected'
);
select throws_ok(
  format('select whipsub_private.verify_identity_assertion(%L,%L,%L,%L)',
    (select assertion from assertion_fixture where label='valid'),
    (select signature from assertion_fixture where label='valid'),
    'credential.write', repeat('a',64)),
  '28000', 'Identity assertion rejected', 'assertion cannot be reused for a different operation'
);
select throws_ok(
  format('select whipsub_private.verify_identity_assertion(%L,%L,%L,%L)',
    (select assertion from assertion_fixture where label='valid'),
    (select signature from assertion_fixture where label='valid'),
    'credential.read', repeat('b',64)),
  '28000', 'Identity assertion rejected', 'assertion cannot be reused with a different payload'
);
select throws_ok(
  format('select whipsub_private.verify_identity_assertion(%L,%L,%L,%L)',
    (select assertion from assertion_fixture where label='valid'),
    (select signature from assertion_fixture where label='valid'),
    'credential.read', repeat('a',64)),
  '28000', 'Identity assertion rejected', 'a consumed assertion nonce cannot be replayed'
);

select * from finish();
reset role;
rollback;
