-- Order verification evidence must be write-once and chronologically valid.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users
  (id,aud,role,email,encrypted_password,email_confirmed_at,
   raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
values
  ('21000000-0000-4000-8000-000000000001','authenticated','authenticated',
   'whipsub-order-guard@example.invalid','',now(),
   '{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb,now(),now());

insert into public.orders
  (id,user_id,service_type,customer_reference,amount_kobo,status,idempotency_key,
   payment_provider,payment_provider_reference,payment_verified_at,
   supplier_provider,supplier_reference,supplier_delivered_at)
values
  ('31000000-0000-4000-8000-000000000001',
   '21000000-0000-4000-8000-000000000001',
   'airtime','08000000000',10000,'successful','order-guard-valid',
   'test-payment','payment-guard-001',now()-interval '2 minutes',
   'test-supplier','supplier-guard-001',now()-interval '1 minute');

set local role service_role;
select throws_ok(
  $$update public.orders set payment_provider='attacker-provider'
    where id='31000000-0000-4000-8000-000000000001'$$,
  'P0001','Verified payment evidence is immutable',
  'verified payment provider cannot be swapped'
);
select throws_ok(
  $$update public.orders set payment_provider_reference='attacker-reference'
    where id='31000000-0000-4000-8000-000000000001'$$,
  'P0001','Verified payment evidence is immutable',
  'verified payment reference cannot be swapped'
);
select throws_ok(
  $$update public.orders set supplier_reference='attacker-delivery'
    where id='31000000-0000-4000-8000-000000000001'$$,
  'P0001','Confirmed supplier delivery evidence is immutable',
  'confirmed supplier reference cannot be swapped'
);
select throws_ok(
  $$update public.orders set supplier_delivered_at=now()
    where id='31000000-0000-4000-8000-000000000001'$$,
  'P0001','Confirmed supplier delivery evidence is immutable',
  'confirmed supplier delivery timestamp cannot be rewritten'
);
select throws_ok(
  $$insert into public.orders
    (user_id,service_type,customer_reference,amount_kobo,status,idempotency_key)
    values ('21000000-0000-4000-8000-000000000001','airtime','08000000001',
      10000,'successful','order-guard-no-evidence')$$,
  'P0001','Successful orders require verified payment evidence',
  'successful order cannot be created without verified payment'
);
select throws_ok(
  $$insert into public.orders
    (user_id,service_type,customer_reference,amount_kobo,status,idempotency_key,
     supplier_provider,supplier_reference,supplier_delivered_at)
    values ('21000000-0000-4000-8000-000000000001','airtime','08000000002',
      10000,'processing','order-guard-no-payment',
      'test-supplier','supplier-before-payment',now())$$,
  'P0001','Supplier delivery cannot be recorded before payment verification',
  'supplier delivery cannot be recorded without payment verification'
);
select throws_ok(
  $$insert into public.orders
    (user_id,service_type,customer_reference,amount_kobo,status,idempotency_key,
     payment_provider,payment_provider_reference,payment_verified_at,
     supplier_provider,supplier_reference,supplier_delivered_at)
    values ('21000000-0000-4000-8000-000000000001','airtime','08000000003',
      10000,'successful','order-guard-time-reversed',
      'test-payment','payment-time-001',now(),
      'test-supplier','supplier-time-001',now()-interval '1 minute')$$,
  'P0001','Supplier delivery timestamp cannot precede payment verification',
  'supplier delivery timestamp must be after payment verification'
);
select ok(exists(select 1 from public.orders
  where id='31000000-0000-4000-8000-000000000001'
    and status='successful'
    and payment_verified_at < supplier_delivered_at),
  'valid successful order retains correctly ordered immutable evidence');
reset role;

select * from finish();
rollback;
