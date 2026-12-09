-- Runtime customer isolation for trusted delivery receipts.
-- Fixtures are disposable and all changes roll back after the assertions.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

insert into auth.users
  (id, aud, role, email, encrypted_password, email_confirmed_at,
   raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('20000000-0000-4000-8000-000000000001','authenticated','authenticated','whipsub-receipt-owner@example.invalid','',now(),'{ "provider":"email","providers":["email"] }'::jsonb,'{}'::jsonb,now(),now()),
  ('20000000-0000-4000-8000-000000000002','authenticated','authenticated','whipsub-receipt-other@example.invalid','',now(),'{ "provider":"email","providers":["email"] }'::jsonb,'{}'::jsonb,now(),now());

insert into public.orders
  (id,user_id,service_type,customer_reference,amount_kobo,status,idempotency_key,
   payment_provider,payment_provider_reference,payment_verified_at,
   supplier_provider,supplier_reference,supplier_delivered_at)
values
  ('30000000-0000-4000-8000-000000000001',
   '20000000-0000-4000-8000-000000000001',
   'airtime','08000000000',10000,'successful','receipt-rls-owner',
   'test-payment','payment-receipt-rls-001',now(),
   'test-supplier','supplier-receipt-rls-001',now());

set local role service_role;
select public.create_customer_receipt('30000000-0000-4000-8000-000000000001');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
select is((select count(*)::integer from public.customer_receipts),1,
  'customer can read their own verified delivery receipt');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
select is((select count(*)::integer from public.customer_receipts),0,
  'another customer cannot read someone else receipt');
reset role;

select ok(not has_table_privilege('authenticated','public.customer_receipts','INSERT'),
  'customers cannot directly insert or forge delivery receipts');
select * from finish();
rollback;
