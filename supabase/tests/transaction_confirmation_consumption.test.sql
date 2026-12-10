-- Atomic consumption requires a verified, unexpired, order-bound challenge.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users
  (id,aud,role,email,encrypted_password,email_confirmed_at,
   raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
values
  ('22000000-0000-4000-8000-000000000001','authenticated','authenticated',
   'whipsub-confirm-consume@example.invalid','',now(),
   '{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb,now(),now());

insert into public.service_catalog
  (id,service_type,provider,product_code,product_name,selling_price_kobo,active)
values
  ('32000000-0000-4000-8000-000000000001','airtime','test','airtime-100',
   'Test airtime',10000,true);

insert into public.customer_confirmation_challenges
  (id,user_id,method,challenge,order_snapshot,snapshot_hash,idempotency_key,expires_at,verified_at)
values
  ('42000000-0000-4000-8000-000000000001',
   '22000000-0000-4000-8000-000000000001','pin',
   repeat('a',64),
   jsonb_build_object(
     'service_type','airtime',
     'catalog_item_id','32000000-0000-4000-8000-000000000001',
     'customer_reference','08000000000',
     'amount_kobo',10000,
     'idempotency_key','confirmation-consume-001'
   ),
   repeat('b',64),'confirmation-consume-001',now()+interval '5 minutes',now());

select ok(exists(select 1 from information_schema.columns
  where table_schema='public' and table_name='customer_confirmation_challenges'
    and column_name='verified_at'),
  'challenge storage records successful server verification time');
select ok(has_function_privilege('service_role',
  'public.consume_customer_confirmation(uuid,uuid,text)','EXECUTE'),
  'trusted server role can execute the atomic consume operation');
select ok(not has_function_privilege('authenticated',
  'public.consume_customer_confirmation(uuid,uuid,text)','EXECUTE')
  and not has_function_privilege('anon',
  'public.consume_customer_confirmation(uuid,uuid,text)','EXECUTE'),
  'browser roles cannot consume transaction approvals');

set local role service_role;
select lives_ok(
  $$select public.consume_customer_confirmation(
    '42000000-0000-4000-8000-000000000001',
    '22000000-0000-4000-8000-000000000001',repeat('b',64))$$,
  'verified challenge creates a pending-payment order');

select ok(exists(select 1 from public.orders
  where idempotency_key='confirmation-consume-001'
    and status='awaiting_payment'
    and amount_kobo=10000
    and customer_reference='08000000000'),
  'created order exactly matches the reviewed purchase snapshot');
select ok((select consumed_at is not null
  from public.customer_confirmation_challenges
  where id='42000000-0000-4000-8000-000000000001'),
  'challenge is consumed in the same database transaction');

select lives_ok(
  $$select public.consume_customer_confirmation(
    '42000000-0000-4000-8000-000000000001',
    '22000000-0000-4000-8000-000000000001',repeat('b',64))$$,
  'a safe retry returns the existing order');

select is((select count(*)::integer from public.orders
  where idempotency_key='confirmation-consume-001'),1,
  'retries cannot create a duplicate order');

select throws_ok(
  $$select public.consume_customer_confirmation(
    '42000000-0000-4000-8000-000000000001',
    '22000000-0000-4000-8000-000000000001',repeat('c',64))$$,
  'P0001','Transaction confirmation already used',
  'a consumed challenge cannot authorise a different snapshot'
);
reset role;

select * from finish();
rollback;
