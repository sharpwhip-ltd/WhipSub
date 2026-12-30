begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  created_at, updated_at
) values (
  'a1100000-0000-4000-8000-000000000001',
  'authenticated', 'authenticated', 'run1-throttle@example.invalid',
  '', now(), now(), now()
) on conflict (id) do nothing;

select is(
  (select (public.record_customer_transaction_auth_failure(
    'a1100000-0000-4000-8000-000000000001', 'pin-verify')).failed_attempts),
  1,
  'first failure creates an atomic throttle row'
);

select is(
  (select (public.record_customer_transaction_auth_failure(
    'a1100000-0000-4000-8000-000000000001', 'pin-verify')).failed_attempts),
  2,
  'second failure increments through the INSERT alias'
);

select is(
  (select (public.record_customer_transaction_auth_failure(
    'a1100000-0000-4000-8000-000000000001', 'pin-verify')).failed_attempts),
  3,
  'third failure increments without invalid target-table references'
);

select ok(
  (select locked_until is null
   from public.customer_transaction_auth_limits
   where user_id = 'a1100000-0000-4000-8000-000000000001'
     and purpose = 'pin-verify'),
  'lock is not applied before the fifth failure'
);

select * from finish();
rollback;
