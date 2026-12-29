-- Runtime customer isolation and trusted delivery-receipt safeguards.
-- Fixtures are disposable and all changes roll back after the assertions.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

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
   'test-payment','payment-receipt-rls-001',now()-interval '2 minutes',
   'test-supplier','supplier-receipt-rls-001',now()-interval '1 minute'),
  ('30000000-0000-4000-8000-000000000002',
   '20000000-0000-4000-8000-000000000001',
   'airtime','08000000001',10000,'awaiting_payment','receipt-unpaid',
   null,null,null,null,null,null),
  ('30000000-0000-4000-8000-000000000003',
   '20000000-0000-4000-8000-000000000001',
   'airtime','08000000002',10000,'paid','receipt-no-delivery',
   'test-payment','payment-receipt-rls-003',now(),
   null,null,null),
  ('30000000-0000-4000-8000-000000000004',
   '20000000-0000-4000-8000-000000000001',
   'airtime','08000000003',10000,'failed','receipt-failed',
   'test-payment','payment-receipt-rls-004',now()-interval '2 minutes',
   'test-supplier','supplier-receipt-rls-004',now()-interval '1 minute');

set local role service_role;
select ok(public.create_customer_receipt('30000000-0000-4000-8000-000000000001') is not null,
  'verified payment and supplier delivery create a receipt');
select is(
  public.create_customer_receipt('30000000-0000-4000-8000-000000000001'),
  (select id from public.customer_receipts where order_id='30000000-0000-4000-8000-000000000001'),
  'retry returns the same receipt without creating a duplicate'
);
select throws_ok(
  $$select public.create_customer_receipt('30000000-0000-4000-8000-000000000002')$$,
  'P0001',
  'Receipt requires verified payment and confirmed supplier delivery',
  'unpaid order cannot receive a receipt'
);
select throws_ok(
  $$select public.create_customer_receipt('30000000-0000-4000-8000-000000000003')$$,
  'P0001',
  'Receipt requires verified payment and confirmed supplier delivery',
  'paid order without supplier delivery cannot receive a receipt'
);
select throws_ok(
  $$select public.create_customer_receipt('30000000-0000-4000-8000-000000000004')$$,
  'P0001',
  'Receipt requires verified payment and confirmed supplier delivery',
  'failed order cannot receive a receipt even when evidence fields exist'
);
reset role;

select is(
  (select delivered_at from public.customer_receipts where order_id='30000000-0000-4000-8000-000000000001'),
  (select supplier_delivered_at from public.orders where id='30000000-0000-4000-8000-000000000001'),
  'receipt delivery timestamp is copied from the verified order'
);
select ok(has_function_privilege('service_role','public.create_customer_receipt(uuid)','EXECUTE'),
  'only the trusted server role can call receipt creation');
select ok(not has_function_privilege('anon','public.create_customer_receipt(uuid)','EXECUTE')
  and not has_function_privilege('authenticated','public.create_customer_receipt(uuid)','EXECUTE'),
  'browser roles cannot call receipt creation');
select ok((select proconfig @> array['search_path=""'] from pg_proc
  where oid='public.create_customer_receipt(uuid)'::regprocedure),
  'receipt creation uses an empty trusted search_path');
select ok(not has_table_privilege('service_role','public.customer_receipts','INSERT'),
  'service role cannot bypass the trusted receipt function with direct inserts');
select ok(
  not has_table_privilege('service_role','public.customer_receipts','INSERT')
  and not has_table_privilege('service_role','public.customer_receipts','UPDATE')
  and not has_table_privilege('service_role','public.customer_receipts','DELETE')
  and not has_table_privilege('service_role','public.customer_receipts','TRUNCATE')
  and not has_table_privilege('service_role','public.customer_receipts','TRIGGER')
  and not has_table_privilege('service_role','public.customer_receipts','REFERENCES'),
  'service role has no direct receipt mutation or table-control privileges'
);
select ok(
  not has_table_privilege('anon','public.customer_receipts','SELECT')
  and not has_table_privilege('anon','public.customer_receipts','TRUNCATE')
  and not has_table_privilege('authenticated','public.customer_receipts','INSERT')
  and not has_table_privilege('authenticated','public.customer_receipts','UPDATE')
  and not has_table_privilege('authenticated','public.customer_receipts','DELETE')
  and not has_table_privilege('authenticated','public.customer_receipts','TRUNCATE')
  and not has_table_privilege('authenticated','public.customer_receipts','TRIGGER')
  and not has_table_privilege('authenticated','public.customer_receipts','REFERENCES'),
  'browser roles have only the intended authenticated receipt read access'
);
select ok(
  not has_table_privilege('authenticated','public.customer_receipts','INSERT')
  and not has_table_privilege('authenticated','public.customer_receipts','UPDATE')
  and not has_table_privilege('authenticated','public.customer_receipts','DELETE'),
  'customers cannot mutate receipt records directly'
);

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
select ok(
  (select prosecdef from pg_catalog.pg_proc
   where oid = 'public.validate_customer_receipt_order()'::regprocedure),
  'receipt trigger validation remains SECURITY DEFINER'
);
select ok(
  (select proconfig @> array['search_path=""']
   from pg_catalog.pg_proc
   where oid = 'public.validate_customer_receipt_order()'::regprocedure),
  'receipt trigger uses an empty trusted search_path'
);
select ok(
  (select prosecdef from pg_catalog.pg_proc
   where oid = 'public.handle_new_user()'::regprocedure),
  'new-user trigger remains SECURITY DEFINER'
);
select ok(
  (select proconfig @> array['search_path=pg_catalog, public']
   from pg_catalog.pg_proc
   where oid = 'public.handle_new_user()'::regprocedure),
  'new-user trigger uses a trusted search_path'
);
select * from finish();
rollback;
