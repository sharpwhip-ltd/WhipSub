-- Customer account settings RLS and duplicate-request protection.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users
  (id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
values
  ('20000000-0000-4000-8000-000000000001','authenticated','authenticated','account-settings-a@example.invalid','',now(),'{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb,now(),now()),
  ('20000000-0000-4000-8000-000000000002','authenticated','authenticated','account-settings-b@example.invalid','',now(),'{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb,now(),now());

set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
insert into public.account_deletion_requests(user_id,reason)
values ('20000000-0000-4000-8000-000000000001','Customer settings test');
select is((select count(*)::integer from public.account_deletion_requests),1,
  'customer can read their own account deletion request');
select throws_ok(
  $$insert into public.account_deletion_requests(user_id,reason)
    values ('20000000-0000-4000-8000-000000000001','Duplicate request test')$$,
  '23505',
  'duplicate key value violates unique constraint "account_deletion_one_open_request_per_user"',
  'duplicate open account deletion request is rejected'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"20000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select is((select count(*)::integer from public.account_deletion_requests),0,
  'customer cannot read another account deletion request');
select throws_ok(
  $$insert into public.account_deletion_requests(user_id,reason)
    values ('20000000-0000-4000-8000-000000000001','Impersonation test')$$,
  '42501',
  'new row violates row-level security policy for table "account_deletion_requests"',
  'customer cannot submit a deletion request for another account'
);
reset role;

select * from finish();
rollback;
