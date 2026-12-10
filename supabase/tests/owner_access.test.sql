-- Runtime RLS isolation tests using disposable local auth identities.
-- All fixtures are created inside this transaction and rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users
  (id, aud, role, email, encrypted_password, email_confirmed_at,
   raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('10000000-0000-4000-8000-000000000001','authenticated','authenticated','whipsub-owner-test@example.invalid','',now(),'{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb,now(),now()),
  ('10000000-0000-4000-8000-000000000002','authenticated','authenticated','whipsub-finance-test@example.invalid','',now(),'{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb,now(),now()),
  ('10000000-0000-4000-8000-000000000003','authenticated','authenticated','whipsub-support-test@example.invalid','',now(),'{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb,now(),now()),
  ('10000000-0000-4000-8000-000000000004','authenticated','authenticated','whipsub-admin-test@example.invalid','',now(),'{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb,now(),now()),
  ('10000000-0000-4000-8000-000000000005','authenticated','authenticated','whipsub-customer-test@example.invalid','',now(),'{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb,now(),now());

insert into public.admin_users(user_id,role) values
  ('10000000-0000-4000-8000-000000000001','owner'),
  ('10000000-0000-4000-8000-000000000002','finance'),
  ('10000000-0000-4000-8000-000000000003','support'),
  ('10000000-0000-4000-8000-000000000004','admin');

insert into public.owner_notifications(recipient_role,category,title,message)
values
  ('owner','system','Owner test','Owner-only notice'),
  ('finance','payment','Finance test','Finance-only notice'),
  ('support','order','Support test','Support-only notice'),
  ('admin','security','Admin test','Admin-only notice');

set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
select is(public.has_admin_role(array['owner']),false,
  'owner role does not grant privileged access without verified AAL2');
select is((select count(*)::integer from public.financial_accounts),0,
  'owner cannot read financial accounts with AAL1 only');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select is(public.has_admin_role(array['owner']),false,
  'owner role does not grant privileged access when the AAL claim is missing');
select is((select count(*)::integer from public.financial_accounts),0,
  'owner cannot read financial accounts when the AAL claim is missing');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}',true);
select is((select count(*)::integer from public.owner_notifications),4,
  'owner can read notifications across staff roles');
select is((select count(*)::integer from public.financial_accounts),16,
  'owner can read financial account definitions');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
select is((select count(*)::integer from public.owner_notifications),1,
  'finance can read only finance notifications');
select is((select count(*)::integer from public.financial_accounts),16,
  'finance can read financial account definitions');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal2"}',true);
select is((select count(*)::integer from public.owner_notifications),1,
  'support can read only support notifications');
select is((select count(*)::integer from public.financial_accounts),0,
  'support cannot read financial account definitions');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000004","role":"authenticated","aal":"aal2"}',true);
select is((select count(*)::integer from public.owner_notifications),1,
  'admin can read only admin notifications');
select is((select count(*)::integer from public.financial_accounts),0,
  'admin cannot read financial account definitions');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',true);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000005","role":"authenticated","aal":"aal2"}',true);
select is((select count(*)::integer from public.owner_notifications),0,
  'ordinary customer cannot read staff notifications');
select is((select count(*)::integer from public.financial_accounts),0,
  'ordinary customer cannot read financial account definitions');
reset role;

select * from finish();
rollback;
