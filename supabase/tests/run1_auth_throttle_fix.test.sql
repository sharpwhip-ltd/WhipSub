begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  created_at, updated_at
) values (
  'a1100000-0000-4000-8000-000000000001',
  'authenticated', 'authenticated', 'run1-throttle@example.invalid',
  '', now(), now(), now()
) on conflict (id) do nothing;

select is(
  (select failed_attempts from public.record_customer_transaction_auth_failure(
    'a1100000-0000-4000-8000-000000000001', 'pin-verify')),
  1,
  'first failure creates an atomic throttle row'
);
select is(
  (select failed_attempts from public.record_customer_transaction_auth_failure(
    'a1100000-0000-4000-8000-000000000001', 'pin-verify')),
  2,
  'second failure increments through the INSERT alias'
);
select is(
  (select failed_attempts from public.record_customer_transaction_auth_failure(
    'a1100000-0000-4000-8000-000000000001', 'pin-verify')),
  3,
  'third failure increments without invalid target-table references'
);
select is(
  (select failed_attempts from public.record_customer_transaction_auth_failure(
    'a1100000-0000-4000-8000-000000000001', 'pin-verify')),
  4,
  'fourth failure remains below the lock threshold'
);
select ok(
  (select locked_until > now()
   from public.record_customer_transaction_auth_failure(
     'a1100000-0000-4000-8000-000000000001', 'pin-verify')),
  'fifth failure atomically applies the lock'
);

select * from finish();
rollback;
