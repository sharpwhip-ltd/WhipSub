-- Private transaction-authentication storage contract.
-- Tests schema and access boundaries only; no authentication endpoint is live.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

select ok(to_regclass('public.customer_transaction_credentials') is not null,
  'private transaction credential table exists');
select ok(to_regclass('public.customer_confirmation_challenges') is not null,
  'one-time confirmation challenge table exists');
select ok(to_regclass('public.customer_transaction_auth_attempts') is not null,
  'server-side failed-attempt state table exists');

select ok((select relrowsecurity from pg_class where oid='public.customer_transaction_credentials'::regclass),
  'credential storage has row-level security enabled');
select ok((select relrowsecurity from pg_class where oid='public.customer_confirmation_challenges'::regclass),
  'challenge storage has row-level security enabled');
select ok((select relrowsecurity from pg_class where oid='public.customer_transaction_auth_attempts'::regclass),
  'attempt storage has row-level security enabled');

select ok(not has_table_privilege('anon','public.customer_transaction_credentials','SELECT')
  and not has_table_privilege('authenticated','public.customer_transaction_credentials','SELECT'),
  'browser roles cannot read transaction credentials');
select ok(not has_table_privilege('anon','public.customer_confirmation_challenges','SELECT')
  and not has_table_privilege('authenticated','public.customer_confirmation_challenges','SELECT'),
  'browser roles cannot read transaction challenges');
select ok(not has_table_privilege('anon','public.customer_transaction_auth_attempts','SELECT')
  and not has_table_privilege('authenticated','public.customer_transaction_auth_attempts','SELECT'),
  'browser roles cannot read rate-limit state');

select ok(has_table_privilege('service_role','public.customer_transaction_credentials','SELECT,INSERT,UPDATE,DELETE'),
  'trusted server role can manage transaction credentials');
select ok(has_table_privilege('service_role','public.customer_confirmation_challenges','SELECT,INSERT,UPDATE,DELETE'),
  'trusted server role can manage confirmation challenges');
select ok(has_table_privilege('service_role','public.customer_transaction_auth_attempts','SELECT,INSERT,UPDATE,DELETE'),
  'trusted server role can manage attempt state');

select ok(exists(select 1 from pg_indexes where schemaname='public'
  and indexname='customer_transaction_one_active_pin'),
  'only one active PIN credential per customer is enforced');
select ok(exists(select 1 from pg_indexes where schemaname='public'
  and indexname='customer_confirmation_challenges_expiry_idx'),
  'unconsumed expiring challenges have a cleanup index');

select * from finish();
rollback;
