begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

select ok((select relrowsecurity from pg_class where oid='public.customer_webauthn_challenges'::regclass),
  'WebAuthn challenges have RLS enabled');
select ok((select relrowsecurity from pg_class where oid='public.customer_transaction_auth_limits'::regclass),
  'authentication throttles have RLS enabled');
select ok(not has_table_privilege('anon','public.customer_webauthn_challenges','SELECT')
  and not has_table_privilege('authenticated','public.customer_webauthn_challenges','SELECT'),
  'browser roles cannot read WebAuthn challenges');
select ok(not has_table_privilege('anon','public.customer_transaction_auth_limits','SELECT')
  and not has_table_privilege('authenticated','public.customer_transaction_auth_limits','SELECT'),
  'browser roles cannot read throttle state');
select ok(has_table_privilege('service_role','public.customer_webauthn_challenges','SELECT,INSERT,UPDATE,DELETE'),
  'service role can manage WebAuthn challenges');
select ok(has_table_privilege('service_role','public.customer_transaction_auth_limits','SELECT,INSERT,UPDATE,DELETE'),
  'service role can manage throttle state');
select ok(exists(select 1 from information_schema.columns where table_schema='public'
  and table_name='customer_transaction_credentials' and column_name='webauthn_transports'),
  'passkey transports are persisted');
select ok(exists(select 1 from information_schema.columns where table_schema='public'
  and table_name='customer_transaction_credentials' and column_name='webauthn_device_type'),
  'passkey device type is persisted');
select ok(exists(select 1 from pg_proc where proname='mark_customer_confirmation_verified'
  and prosecdef and has_function_privilege('service_role',oid,'EXECUTE')
  and not has_function_privilege('authenticated',oid,'EXECUTE')),
  'transaction challenge verification is service-only');
select ok(exists(select 1 from pg_proc where proname='complete_customer_webauthn_registration'
  and prosecdef and has_function_privilege('service_role',oid,'EXECUTE')
  and not has_function_privilege('authenticated',oid,'EXECUTE')),
  'passkey registration completion is service-only');
select ok(exists(select 1 from pg_proc where proname='complete_customer_webauthn_authentication'
  and prosecdef and has_function_privilege('service_role',oid,'EXECUTE')
  and not has_function_privilege('authenticated',oid,'EXECUTE')),
  'passkey authentication completion is service-only');
select ok(exists(select 1 from pg_proc where proname='record_customer_transaction_auth_failure'
  and prosecdef and has_function_privilege('service_role',oid,'EXECUTE')
  and not has_function_privilege('authenticated',oid,'EXECUTE')),
  'failed authentication recording is service-only');
select ok(exists(select 1 from pg_proc where proname='clear_customer_transaction_auth_failures'
  and prosecdef and has_function_privilege('service_role',oid,'EXECUTE')
  and not has_function_privilege('authenticated',oid,'EXECUTE')),
  'throttle reset is service-only');
select ok(not exists(select 1 from pg_policies where schemaname='public'
  and tablename in ('customer_webauthn_challenges','customer_transaction_auth_limits')),
  'no browser RLS policies expose authentication state');

select * from finish();
rollback;
