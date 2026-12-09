-- Run with: supabase test db
-- Requires the new WhipSub migrations to be applied to the local test database.
-- All journal fixtures are rolled back; this never touches production data.

begin;
create extension if not exists pgtap with schema extensions;

select plan(21);

select ok(
  to_regprocedure('public.create_customer_receipt(uuid)') is not null,
  'trusted receipt creation function exists'
);
select ok(
  has_function_privilege('service_role', 'public.create_customer_receipt(uuid)', 'EXECUTE'),
  'only trusted service role is granted receipt creation'
);
select ok(
  not has_function_privilege('anon', 'public.create_customer_receipt(uuid)', 'EXECUTE'),
  'anonymous users cannot create receipts'
);
select ok(
  not has_function_privilege('authenticated', 'public.create_customer_receipt(uuid)', 'EXECUTE'),
  'signed-in customers cannot create receipts directly'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.customer_receipts'::regclass),
  'receipt table has row-level security enabled'
);
select ok(
  not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'customer_receipts'
      and cmd in ('INSERT','UPDATE','DELETE','ALL')
  ),
  'receipt table has no client write policies'
);
select ok(
  (select prosecdef from pg_proc where oid = 'public.create_customer_receipt(uuid)'::regprocedure),
  'receipt creation runs as a security-definer function'
);
select ok(
  has_function_privilege('service_role', 'public.post_financial_journal(text,text,jsonb,text,text)', 'EXECUTE'),
  'trusted service role can post financial journals'
);
select ok(
  not has_function_privilege('authenticated', 'public.post_financial_journal(text,text,jsonb,text,text)', 'EXECUTE'),
  'customers cannot post financial journals'
);
select ok(
  (select count(*) = 2
   from pg_trigger
   where tgname in ('financial_journal_entries_immutable','financial_journal_lines_immutable')
     and not tgisinternal),
  'both journal tables have append-only mutation guards'
);

select ok(
  has_function_privilege('service_role', 'public.claim_provider_event(text,text,text)', 'EXECUTE'),
  'trusted service role can claim provider events'
);
select ok(
  not has_function_privilege('anon', 'public.claim_provider_event(text,text,text)', 'EXECUTE'),
  'anonymous users cannot claim provider events'
);
select ok(
  has_function_privilege('service_role', 'public.complete_provider_event(uuid,uuid,text,text)', 'EXECUTE'),
  'trusted service role can complete provider events'
);
select ok(
  not has_function_privilege('authenticated', 'public.complete_provider_event(uuid,uuid,text,text)', 'EXECUTE'),
  'customers cannot complete provider events'
);
select ok(
  has_function_privilege('service_role', 'public.create_finance_operation(text,bigint,uuid,text,text,text,uuid)', 'EXECUTE'),
  'trusted service role can create refund and expense requests'
);
select ok(
  has_function_privilege('service_role', 'public.review_finance_operation(uuid,text,uuid,text)', 'EXECUTE'),
  'trusted service role can review finance requests'
);
select ok(
  has_function_privilege('service_role', 'public.confirm_finance_operation_settlement(uuid,uuid,uuid)', 'EXECUTE'),
  'trusted service role can confirm verified settlements'
);
select ok(
  not has_function_privilege('authenticated', 'public.create_finance_operation(text,bigint,uuid,text,text,text,uuid)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.review_finance_operation(uuid,text,uuid,text)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.confirm_finance_operation_settlement(uuid,uuid,uuid)', 'EXECUTE'),
  'customers cannot directly mutate finance operations'
);

-- Seed a controlled double-entry example as the trusted database role.
-- 10,000 kobo enters the bank; 2,000 is transferred to the separate reserve
-- account; 1,000 becomes a supplier payable. Unrestricted cash is 8,000,
-- obligations are 1,000, and estimated available cash must be 7,000.
set local role service_role;

select public.post_financial_journal(
  'pgtap-whipsub-bank-seed',
  'Test bank cash seed',
  '[{"account_code":"cash_bank_available","side":"debit","amount_kobo":10000},{"account_code":"owner_capital","side":"credit","amount_kobo":10000}]'::jsonb
);
select public.post_financial_journal(
  'pgtap-whipsub-reserve-transfer',
  'Test reserve transfer',
  '[{"account_code":"cash_restricted_reserve","side":"debit","amount_kobo":2000},{"account_code":"cash_bank_available","side":"credit","amount_kobo":2000}]'::jsonb
);
select public.post_financial_journal(
  'pgtap-whipsub-supplier-obligation',
  'Test supplier obligation',
  '[{"account_code":"supplier_cost_expense","side":"debit","amount_kobo":1000},{"account_code":"supplier_payables","side":"credit","amount_kobo":1000}]'::jsonb
);

reset role;

select ok(
  (select settled_bank_cash_kobo = 8000 from public.owner_financial_summary),
  'bank cash reflects the transfer into the separate reserve account'
);
select ok(
  (select restricted_reserve_kobo = 2000 from public.owner_financial_summary),
  'restricted reserve remains separately visible'
);
select ok(
  (select estimated_available_bank_cash_kobo = 7000 from public.owner_financial_summary),
  'available cash subtracts obligations without double-counting reserves'
);

select * from finish();
rollback;
