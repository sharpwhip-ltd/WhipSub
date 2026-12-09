-- Bank-account records must never be directly readable by browser roles.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

select ok((select relrowsecurity from pg_class
  where oid='public.payout_accounts'::regclass),
  'payout-account table keeps row-level security enabled');
select ok(not has_table_privilege('anon','public.payout_accounts','SELECT')
  and not has_table_privilege('authenticated','public.payout_accounts','SELECT'),
  'anonymous and customer browser roles cannot read bank-account records');
select ok(not has_table_privilege('authenticated','public.payout_accounts','INSERT')
  and not has_table_privilege('authenticated','public.payout_accounts','UPDATE')
  and not has_table_privilege('authenticated','public.payout_accounts','DELETE'),
  'customer browser roles cannot mutate bank-account records');
select ok(has_table_privilege('service_role','public.payout_accounts','SELECT,INSERT,UPDATE,DELETE'),
  'trusted server role retains access for future encrypted payout APIs');

select * from finish();
rollback;
