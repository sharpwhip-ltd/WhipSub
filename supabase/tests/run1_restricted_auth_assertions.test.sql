begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

-- Provision a disposable test key through the administrator-only function.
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

with seeds(label, operation, payload_hash, iat_offset, exp_offset, jti) as (
  values
    ('valid', 'credential.read', repeat('a',64), 0, 25, 'a2100000-0000-4000-8000-000000000002'),
    ('expired', 'credential.expired', repeat('c',64), -90, -60, 'a2100000-0000-4000-8000-000000000003'),
    ('op_mismatch', 'credential.read', repeat('a',64), 0, 25, 'a2100000-0000-4000-8000-000000000004'),
    ('payload_mismatch', 'credential.read', repeat('a',64), 0, 25, 'a2100000-0000-4000-8000-000000000005'),
    ('replay', 'credential.read', repeat('a',64), 0, 25, 'a2100000-0000-4000-8000-000000000006')
),
claims as (
  select label, payload_hash,
    jsonb_build_object(
      'kid', 'run1-test-v1',
      'sub', 'a2100000-0000-4000-8000-000000000001',
      'op', operation,
      'payload_hash', payload_hash,
      'iat', floor(extract(epoch from clock_timestamp()))::bigint + iat_offset,
      'exp', floor(extract(epoch from clock_timestamp()))::bigint + exp_offset,
      'jti', jti
    ) as value
  from seeds
)
insert into assertion_fixture(label, assertion, signature, payload_hash, user_id)
select label, value::text,
  encode(extensions.hmac(convert_to(value::text, 'UTF8'),
    convert_to('run1-test-hmac-secret-with-at-least-32-bytes', 'UTF8'), 'sha256'), 'hex'),
  payload_hash, 'a2100000-0000-4000-8000-000000000001'::uuid
from claims;

create temporary table assertion_results (
  label text primary key,
  passed boolean not null
) on commit drop;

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

grant select on assertion_fixture to transaction_auth_runtime;
grant insert on assertion_results to transaction_auth_runtime;
set local role transaction_auth_runtime;
do $runtime_checks$
declare
  v_user uuid;
  v_passed boolean;
begin
  v_passed := false;
  begin
    perform whipsub_private.verify_identity_assertion(
      (select assertion from assertion_fixture where label='valid'),
      repeat('0',64), 'credential.read', repeat('a',64)
    );
  exception when sqlstate '28000' then
    v_passed := true;
  end;
  insert into assertion_results values ('invalid_signature', v_passed);

  v_passed := false;
  begin
    v_user := whipsub_private.verify_identity_assertion(
      (select assertion from assertion_fixture where label='valid'),
      (select signature from assertion_fixture where label='valid'),
      'credential.read', repeat('a',64)
    );
    v_passed := v_user = 'a2100000-0000-4000-8000-000000000001'::uuid;
  exception when others then
    v_passed := false;
  end;
  insert into assertion_results values ('valid_assertion', v_passed);

  v_passed := false;
  begin
    perform whipsub_private.verify_identity_assertion(
      (select assertion from assertion_fixture where label='expired'),
      (select signature from assertion_fixture where label='expired'),
      'credential.expired', repeat('c',64)
    );
  exception when sqlstate '28000' then
    v_passed := true;
  end;
  insert into assertion_results values ('expired_assertion', v_passed);

  v_passed := false;
  begin
    perform whipsub_private.verify_identity_assertion(
      (select assertion from assertion_fixture where label='op_mismatch'),
      (select signature from assertion_fixture where label='op_mismatch'),
      'credential.write', repeat('a',64)
    );
  exception when sqlstate '28000' then
    v_passed := true;
  end;
  insert into assertion_results values ('operation_mismatch', v_passed);

  v_passed := false;
  begin
    perform whipsub_private.verify_identity_assertion(
      (select assertion from assertion_fixture where label='payload_mismatch'),
      (select signature from assertion_fixture where label='payload_mismatch'),
      'credential.read', repeat('b',64)
    );
  exception when sqlstate '28000' then
    v_passed := true;
  end;
  insert into assertion_results values ('payload_mismatch', v_passed);

  v_passed := false;
  begin
    v_user := whipsub_private.verify_identity_assertion(
      (select assertion from assertion_fixture where label='replay'),
      (select signature from assertion_fixture where label='replay'),
      'credential.read', repeat('a',64)
    );
    if v_user = 'a2100000-0000-4000-8000-000000000001'::uuid then
      begin
        perform whipsub_private.verify_identity_assertion(
          (select assertion from assertion_fixture where label='replay'),
          (select signature from assertion_fixture where label='replay'),
          'credential.read', repeat('a',64)
        );
      exception when sqlstate '28000' then
        v_passed := true;
      end;
    end if;
  exception when others then
    v_passed := false;
  end;
  insert into assertion_results values ('replay_rejected', v_passed);
end
$runtime_checks$;
reset role;

select ok((select passed from assertion_results where label='invalid_signature'),
  'invalid signature is rejected by the restricted runtime role');
select ok((select passed from assertion_results where label='valid_assertion'),
  'valid assertion returns only the signed user identity');
select ok((select passed from assertion_results where label='expired_assertion'),
  'expired assertion is rejected by the restricted runtime role');
select ok((select passed from assertion_results where label='operation_mismatch'),
  'assertion cannot be reused for a different operation');
select ok((select passed from assertion_results where label='payload_mismatch'),
  'assertion cannot be reused with a different payload');
select ok((select passed from assertion_results where label='replay_rejected'),
  'a consumed assertion nonce cannot be replayed');

select * from finish();
rollback;
