-- Referral qualification is a non-financial, evidence-gated state transition.
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

insert into auth.users
  (id,aud,role,email,encrypted_password,email_confirmed_at,
   raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
values
  ('22000000-0000-4000-8000-000000000001','authenticated','authenticated','whipsub-ref-run7-1@example.invalid','',now(),'{ "provider":"email","providers":["email"] }'::jsonb,'{}'::jsonb,now(),now()),
  ('22000000-0000-4000-8000-000000000002','authenticated','authenticated','whipsub-ref-run7-2@example.invalid','',now(),'{ "provider":"email","providers":["email"] }'::jsonb,'{}'::jsonb,now(),now()),
  ('22000000-0000-4000-8000-000000000003','authenticated','authenticated','whipsub-ref-run7-3@example.invalid','',now(),'{ "provider":"email","providers":["email"] }'::jsonb,'{}'::jsonb,now(),now()),
  ('22000000-0000-4000-8000-000000000004','authenticated','authenticated','whipsub-ref-run7-4@example.invalid','',now(),'{ "provider":"email","providers":["email"] }'::jsonb,'{}'::jsonb,now(),now());

insert into public.referral_rewards(id,referrer_user_id,referred_user_id,status)
values
 ('23000000-0000-4000-8000-000000000001','22000000-0000-4000-8000-000000000001','22000000-0000-4000-8000-000000000002','pending'),
 ('23000000-0000-4000-8000-000000000002','22000000-0000-4000-8000-000000000001','22000000-0000-4000-8000-000000000003','pending'),
 ('23000000-0000-4000-8000-000000000003','22000000-0000-4000-8000-000000000001','22000000-0000-4000-8000-000000000004','reversed'),
 ('23000000-0000-4000-8000-000000000004','22000000-0000-4000-8000-000000000001','22000000-0000-4000-8000-000000000001','pending');

insert into public.orders
 (id,user_id,service_type,customer_reference,amount_kobo,status,idempotency_key,
  payment_provider,payment_provider_reference,payment_verified_at,
  supplier_provider,supplier_reference,supplier_delivered_at)
values
 ('24000000-0000-4000-8000-000000000001','22000000-0000-4000-8000-000000000002','airtime','08000000001',10000,'successful','run7-good-order',
  'test-payment','run7-payment-1',now()-interval '2 minutes','test-supplier','run7-supplier-1',now()-interval '1 minute'),
 ('24000000-0000-4000-8000-000000000002','22000000-0000-4000-8000-000000000003','airtime','08000000002',10000,'awaiting_payment','run7-unpaid',
  null,null,null,null,null,null),
 ('24000000-0000-4000-8000-000000000003','22000000-0000-4000-8000-000000000003','airtime','08000000003',10000,'paid','run7-no-delivery',
  'test-payment','run7-payment-3',now(),null,null,null),
 ('24000000-0000-4000-8000-000000000004','22000000-0000-4000-8000-000000000003','airtime','08000000004',10000,'failed','run7-failed',
  'test-payment','run7-payment-4',now()-interval '2 minutes','test-supplier','run7-supplier-4',now()-interval '1 minute'),
 ('24000000-0000-4000-8000-000000000005','22000000-0000-4000-8000-000000000004','airtime','08000000005',10000,'successful','run7-wrong-owner',
  'test-payment','run7-payment-5',now()-interval '2 minutes','test-supplier','run7-supplier-5',now()-interval '1 minute'),
 ('24000000-0000-4000-8000-000000000006','22000000-0000-4000-8000-000000000002','airtime','08000000006',10000,'successful','run7-second-good',
  'test-payment','run7-payment-6',now()-interval '2 minutes','test-supplier','run7-supplier-6',now()-interval '1 minute');

select ok(to_regprocedure('public.qualify_referral_reward(uuid,uuid)') is not null,
  'trusted referral qualification function exists');
select ok((select prosecdef from pg_proc where oid='public.qualify_referral_reward(uuid,uuid)'::regprocedure),
  'qualification function is SECURITY DEFINER');
select ok((select proconfig @> array['search_path=pg_catalog, public'] from pg_proc
  where oid='public.qualify_referral_reward(uuid,uuid)'::regprocedure),
  'qualification function uses an empty trusted search_path');
select ok(has_function_privilege('service_role','public.qualify_referral_reward(uuid,uuid)','EXECUTE'),
  'trusted server role can qualify a referral');
select ok(not has_function_privilege('anon','public.qualify_referral_reward(uuid,uuid)','EXECUTE')
  and not has_function_privilege('authenticated','public.qualify_referral_reward(uuid,uuid)','EXECUTE'),
  'browser roles cannot qualify referrals');
select ok(not has_function_privilege('service_role','public.credit_referral_reward(uuid,uuid)','EXECUTE'),
  'wallet-credit routine is disabled for every application role');
select ok(not has_table_privilege('authenticated','public.referral_rewards','UPDATE')
  and not has_table_privilege('service_role','public.referral_rewards','UPDATE'),
  'customers and service role cannot directly mutate referral reward rows');

set local role service_role;
select is(public.qualify_referral_reward(
 '23000000-0000-4000-8000-000000000001','24000000-0000-4000-8000-000000000001'),true,
 'verified delivered order qualifies its own referral');
select is((select status from public.referral_rewards where id='23000000-0000-4000-8000-000000000001'),'eligible',
 'reward changes from pending to eligible');
select is((select qualifying_order_id from public.referral_rewards where id='23000000-0000-4000-8000-000000000001'),
 '24000000-0000-4000-8000-000000000001'::uuid,'qualifying order is recorded');
select is(public.qualify_referral_reward(
 '23000000-0000-4000-8000-000000000001','24000000-0000-4000-8000-000000000001'),true,
 'same qualifying order can be retried idempotently');
select throws_ok(
 $$select public.qualify_referral_reward('23000000-0000-4000-8000-000000000001','24000000-0000-4000-8000-000000000006')$$,
 'P0001','Referral reward is already qualified to a different order',
 'a second order cannot replace the qualifying order');
select throws_ok(
 $$select public.qualify_referral_reward('23000000-0000-4000-8000-000000000002','24000000-0000-4000-8000-000000000005')$$,
 'P0001','Qualifying order must belong to the referred customer',
 'another customer order cannot qualify the referral');
select throws_ok(
 $$select public.qualify_referral_reward('23000000-0000-4000-8000-000000000002','24000000-0000-4000-8000-000000000002')$$,
 'P0001','Qualifying order must be successful',
 'unpaid order cannot qualify the referral');
select throws_ok(
 $$select public.qualify_referral_reward('23000000-0000-4000-8000-000000000002','24000000-0000-4000-8000-000000000003')$$,
 'P0001','Qualifying order must be successful',
 'paid but undelivered order cannot qualify the referral');
select throws_ok(
 $$select public.qualify_referral_reward('23000000-0000-4000-8000-000000000002','24000000-0000-4000-8000-000000000004')$$,
 'P0001','Qualifying order must be successful',
 'failed order cannot qualify the referral');
select throws_ok(
 $$select public.qualify_referral_reward('23000000-0000-4000-8000-000000000003','24000000-0000-4000-8000-000000000005')$$,
 'P0001','Reversed referral rewards cannot qualify',
 'reversed reward cannot be qualified again');
select throws_ok(
 $$select public.qualify_referral_reward('23000000-0000-4000-8000-000000000004','24000000-0000-4000-8000-000000000001')$$,
 'P0001','Self-referral is not eligible',
 'self-referral cannot qualify');
reset role;

select is((select balance_kobo from public.wallets where user_id='22000000-0000-4000-8000-000000000001'),0::bigint,
 'qualification does not change the referrer wallet balance');
select is((select count(*)::integer from public.wallet_ledger
 where reference='referral-reward:23000000-0000-4000-8000-000000000001'),0,
 'qualification does not create a wallet ledger credit');
select is((select amount_kobo from public.referral_rewards where id='23000000-0000-4000-8000-000000000001'),5000::bigint,
 'fixed ₦50 reward amount remains unchanged and is not paid');

select * from finish();
rollback;
