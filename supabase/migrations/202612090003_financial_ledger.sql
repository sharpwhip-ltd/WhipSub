-- Append-only double-entry financial ledger for WhipSub.
-- Apply once after migrations 001 (receipts) and 002 (owner access).
-- All monetary amounts are integer NGN kobo. No client-side posting is allowed.

create table public.financial_accounts (
  code text primary key,
  name text not null,
  account_class text not null
    check (account_class in ('asset','liability','equity','income','expense')),
  normal_side text not null check (normal_side in ('debit','credit')),
  description text not null,
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.financial_accounts
  (code, name, account_class, normal_side, description)
values
  ('cash_provider_clearing', 'Payment provider clearing', 'asset', 'debit', 'Verified funds held by payment providers but not yet settled to the business bank.'),
  ('cash_bank_available', 'Business bank cash', 'asset', 'debit', 'Settled business bank cash before restricted reserves and outstanding obligations.'),
  ('cash_restricted_reserve', 'Restricted cash reserve', 'asset', 'debit', 'Cash intentionally ring-fenced and not available for withdrawal.'),
  ('supplier_prepaid_balance', 'Supplier prepaid balance', 'asset', 'debit', 'Funds prepaid to service suppliers and not yet consumed.'),
  ('customer_refunds_payable', 'Customer refunds payable', 'liability', 'credit', 'Verified refunds owed to customers but not yet paid.'),
  ('supplier_payables', 'Supplier payables', 'liability', 'credit', 'Verified supplier amounts owed but not yet settled.'),
  ('payouts_payable', 'Approved payouts payable', 'liability', 'credit', 'Approved business payouts awaiting settlement.'),
  ('customer_wallet_liability', 'Customer wallet balances', 'liability', 'credit', 'Customer-owned wallet balances; not business revenue.'),
  ('service_revenue', 'Service revenue', 'income', 'credit', 'Revenue earned from completed services.'),
  ('sales_refunds', 'Sales refunds and reversals', 'income', 'credit', 'Contra-revenue for refunds and reversals against service sales.'),
  ('supplier_cost_expense', 'Supplier service costs', 'expense', 'debit', 'Verified cost of services delivered to customers.'),
  ('payment_processing_fee_expense', 'Payment processing fees', 'expense', 'debit', 'Provider fees charged for payment collection or settlement.'),
  ('operating_expense', 'Operating expenses', 'expense', 'debit', 'Verified business operating expenses.'),
  ('chargeback_loss_expense', 'Chargeback losses', 'expense', 'debit', 'Verified chargeback losses not recoverable from another party.'),
  ('owner_capital', 'Owner capital', 'equity', 'credit', 'Capital contributed by the business owner.'),
  ('owner_draws', 'Owner drawings', 'equity', 'debit', 'Owner withdrawals; not an operating expense.')
on conflict (code) do nothing;

create table public.financial_journal_entries (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique check (length(trim(idempotency_key)) between 1 and 200),
  source_provider text,
  source_event_id text,
  description text not null check (length(trim(description)) between 1 and 500),
  payload_hash text not null,
  posted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint financial_journal_source_event_unique
    unique (source_provider, source_event_id)
);

create table public.financial_journal_lines (
  id bigint generated always as identity primary key,
  journal_entry_id uuid not null
    references public.financial_journal_entries(id) on delete restrict,
  account_code text not null
    references public.financial_accounts(code) on delete restrict,
  side text not null check (side in ('debit','credit')),
  amount_kobo bigint not null check (amount_kobo > 0),
  memo text,
  created_at timestamptz not null default now()
);

create index financial_journal_lines_account_idx
  on public.financial_journal_lines(account_code, created_at desc);
create index financial_journal_lines_entry_idx
  on public.financial_journal_lines(journal_entry_id);

alter table public.financial_accounts enable row level security;
alter table public.financial_journal_entries enable row level security;
alter table public.financial_journal_lines enable row level security;

create policy "owner finance reads financial accounts"
  on public.financial_accounts
  for select to authenticated
  using (public.has_admin_role(array['owner','finance']));

create policy "owner finance reads financial journal entries"
  on public.financial_journal_entries
  for select to authenticated
  using (public.has_admin_role(array['owner','finance']));

create policy "owner finance reads financial journal lines"
  on public.financial_journal_lines
  for select to authenticated
  using (public.has_admin_role(array['owner','finance']));

revoke all on public.financial_accounts, public.financial_journal_entries,
  public.financial_journal_lines from anon, authenticated, service_role;
grant select on public.financial_accounts, public.financial_journal_entries,
  public.financial_journal_lines to authenticated;

create or replace function public.reject_financial_ledger_mutation()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  raise exception 'Financial ledger records are immutable';
end;
$$;

create trigger financial_journal_entries_immutable
before update or delete on public.financial_journal_entries
for each row execute function public.reject_financial_ledger_mutation();

create trigger financial_journal_lines_immutable
before update or delete on public.financial_journal_lines
for each row execute function public.reject_financial_ledger_mutation();

create or replace function public.post_financial_journal(
  p_idempotency_key text,
  p_description text,
  p_lines jsonb,
  p_source_provider text default null,
  p_source_event_id text default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_entry_id uuid;
  v_existing_hash text;
  v_payload_hash text;
  v_debits numeric;
  v_credits numeric;
  v_line_count integer;
begin
  if p_idempotency_key is null or length(trim(p_idempotency_key)) not between 1 and 200 then
    raise exception 'A valid idempotency key is required';
  end if;
  if p_description is null or length(trim(p_description)) not between 1 and 500 then
    raise exception 'A valid journal description is required';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' then
    raise exception 'Journal lines must be a JSON array';
  end if;

  v_line_count := jsonb_array_length(p_lines);
  if v_line_count < 2 then
    raise exception 'A journal requires at least two lines';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_lines) as item(line)
    where jsonb_typeof(item.line->'amount_kobo') <> 'number'
       or (item.line->>'amount_kobo') !~ '^[0-9]+
  if exists (
    select 1
    from jsonb_to_recordset(p_lines)
      as x(account_code text, side text, amount_kobo bigint, memo text)
    left join public.financial_accounts a on a.code = x.account_code and a.enabled
    where x.account_code is null
       or a.code is null
       or x.side not in ('debit','credit')
       or x.amount_kobo is null
       or x.amount_kobo <= 0
  ) then
    raise exception 'Journal contains an invalid account, side or amount';
  end if;

  select
    coalesce(sum(x.amount_kobo) filter (where x.side = 'debit'), 0),
    coalesce(sum(x.amount_kobo) filter (where x.side = 'credit'), 0)
  into v_debits, v_credits
  from jsonb_to_recordset(p_lines)
    as x(account_code text, side text, amount_kobo bigint, memo text);

  if v_debits <= 0 or v_debits <> v_credits then
    raise exception 'Journal debits and credits must be equal and greater than zero';
  end if;

  if (nullif(trim(p_source_provider), '') is null) <> (nullif(trim(p_source_event_id), '') is null) then
    raise exception 'Source provider and source event ID must be supplied together';
  end if;

  v_payload_hash := encode(
    digest(
      convert_to(
        jsonb_build_object(
          'description', trim(p_description),
          'source_provider', p_source_provider,
          'source_event_id', p_source_event_id,
          'lines', p_lines
        )::text,
        'UTF8'
      ),
      'sha256'
    ),
    'hex'
  );

  insert into public.financial_journal_entries
    (idempotency_key, source_provider, source_event_id, description, payload_hash)
  values
    (trim(p_idempotency_key), nullif(trim(p_source_provider), ''),
     nullif(trim(p_source_event_id), ''), trim(p_description), v_payload_hash)
  on conflict (idempotency_key) do nothing
  returning id into v_entry_id;

  if v_entry_id is null then
    select id, payload_hash
      into v_entry_id, v_existing_hash
    from public.financial_journal_entries
    where idempotency_key = trim(p_idempotency_key)
    for update;

    if v_existing_hash is distinct from v_payload_hash then
      raise exception 'Idempotency key was already used with different journal data';
    end if;
    return v_entry_id;
  end if;

  insert into public.financial_journal_lines
    (journal_entry_id, account_code, side, amount_kobo, memo)
  select
    v_entry_id, x.account_code, x.side, x.amount_kobo, x.memo
  from jsonb_to_recordset(p_lines)
    as x(account_code text, side text, amount_kobo bigint, memo text);

  return v_entry_id;
exception
  when unique_violation then
    raise exception 'Journal source event or idempotency key has already been posted';
end;
$$;

revoke all on function public.post_financial_journal(text,text,jsonb,text,text)
  from public, anon, authenticated, service_role;
grant execute on function public.post_financial_journal(text,text,jsonb,text,text)
  to service_role;

-- Views use invoker permissions so underlying RLS remains effective.
create or replace view public.financial_account_balances
with (security_invoker = true)
as
select
  a.code,
  a.name,
  a.account_class,
  a.normal_side,
  coalesce(sum(
    case when l.side = a.normal_side then l.amount_kobo else -l.amount_kobo end
  ), 0)::numeric as balance_kobo
from public.financial_accounts a
left join public.financial_journal_lines l on l.account_code = a.code
where a.enabled
group by a.code, a.name, a.account_class, a.normal_side;

create or replace view public.owner_financial_summary
with (security_invoker = true)
as
with balances as (
  select
    a.account_class,
    a.code,
    coalesce(sum(
      case when l.side = a.normal_side then l.amount_kobo else -l.amount_kobo end
    ), 0)::numeric as balance_kobo
  from public.financial_accounts a
  left join public.financial_journal_lines l on l.account_code = a.code
  where a.enabled
  group by a.account_class, a.code, a.normal_side
)
select
  coalesce(sum(balance_kobo) filter (where code = 'service_revenue'), 0) as gross_service_revenue_kobo,
  greatest(0, -coalesce(sum(balance_kobo) filter (where code = 'sales_refunds'), 0)) as refunds_and_reversals_kobo,
  coalesce(sum(balance_kobo) filter (where account_class = 'expense'), 0) as operating_and_supplier_costs_kobo,
  (coalesce(sum(balance_kobo) filter (where account_class = 'income'), 0)
    - coalesce(sum(balance_kobo) filter (where account_class = 'expense'), 0)) as net_income_kobo,
  coalesce(sum(balance_kobo) filter (where code = 'cash_provider_clearing'), 0) as provider_clearing_kobo,
  coalesce(sum(balance_kobo) filter (where code = 'cash_bank_available'), 0) as settled_bank_cash_kobo,
  coalesce(sum(balance_kobo) filter (where code = 'cash_restricted_reserve'), 0) as restricted_reserve_kobo,
  coalesce(sum(balance_kobo) filter (where code = 'supplier_prepaid_balance'), 0) as supplier_prepaid_kobo,
  coalesce(sum(balance_kobo) filter (where code in ('customer_refunds_payable','supplier_payables','payouts_payable','customer_wallet_liability')), 0) as outstanding_obligations_kobo,
  greatest(
    0,
    coalesce(sum(balance_kobo) filter (where code = 'cash_bank_available'), 0)
    - coalesce(sum(balance_kobo) filter (where code in ('customer_refunds_payable','supplier_payables','payouts_payable','customer_wallet_liability')), 0)
  ) as estimated_available_bank_cash_kobo
from balances;

grant select on public.financial_account_balances, public.owner_financial_summary to authenticated;

-- IMPORTANT: the available-cash figure is an accounting estimate from posted
-- entries, not a bank/provider live balance. Reconcile against verified statements
-- and provider settlement records before authorising any withdrawal.

-- Daily posted activity for owner/finance reporting. Unposted estimates and
-- unverified provider events never appear in these totals.
create or replace view public.owner_financial_daily_summary
with (security_invoker = true)
as
select
  (e.posted_at at time zone 'Africa/Lagos')::date as business_date,
  coalesce(sum(case when a.code = 'service_revenue' and l.side = 'credit' then l.amount_kobo
                    when a.code = 'service_revenue' and l.side = 'debit' then -l.amount_kobo else 0 end), 0)::numeric as service_revenue_kobo,
  greatest(0, coalesce(sum(case when a.code = 'sales_refunds' and l.side = 'debit' then l.amount_kobo
                                when a.code = 'sales_refunds' and l.side = 'credit' then -l.amount_kobo else 0 end), 0))::numeric as refunds_kobo,
  coalesce(sum(case when a.account_class = 'expense' and l.side = 'debit' then l.amount_kobo
                    when a.account_class = 'expense' and l.side = 'credit' then -l.amount_kobo else 0 end), 0)::numeric as expenses_kobo,
  (
    coalesce(sum(case when a.code = 'service_revenue' and l.side = 'credit' then l.amount_kobo
                      when a.code = 'service_revenue' and l.side = 'debit' then -l.amount_kobo else 0 end), 0)
    - greatest(0, coalesce(sum(case when a.code = 'sales_refunds' and l.side = 'debit' then l.amount_kobo
                                    when a.code = 'sales_refunds' and l.side = 'credit' then -l.amount_kobo else 0 end), 0))
    - coalesce(sum(case when a.account_class = 'expense' and l.side = 'debit' then l.amount_kobo
                        when a.account_class = 'expense' and l.side = 'credit' then -l.amount_kobo else 0 end), 0)
  )::numeric as net_profit_kobo
from public.financial_journal_entries e
join public.financial_journal_lines l on l.journal_entry_id = e.id
join public.financial_accounts a on a.code = l.account_code
group by (e.posted_at at time zone 'Africa/Lagos')::date;

grant select on public.owner_financial_daily_summary to authenticated;

  ) then
    raise exception 'Journal amounts must be positive whole-number kobo values';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_lines)
      as x(account_code text, side text, amount_kobo bigint, memo text)
    left join public.financial_accounts a on a.code = x.account_code and a.enabled
    where x.account_code is null
       or a.code is null
       or x.side not in ('debit','credit')
       or x.amount_kobo is null
       or x.amount_kobo <= 0
  ) then
    raise exception 'Journal contains an invalid account, side or amount';
  end if;

  select
    coalesce(sum(x.amount_kobo) filter (where x.side = 'debit'), 0),
    coalesce(sum(x.amount_kobo) filter (where x.side = 'credit'), 0)
  into v_debits, v_credits
  from jsonb_to_recordset(p_lines)
    as x(account_code text, side text, amount_kobo bigint, memo text);

  if v_debits <= 0 or v_debits <> v_credits then
    raise exception 'Journal debits and credits must be equal and greater than zero';
  end if;

  if (nullif(trim(p_source_provider), '') is null) <> (nullif(trim(p_source_event_id), '') is null) then
    raise exception 'Source provider and source event ID must be supplied together';
  end if;

  v_payload_hash := encode(
    digest(
      convert_to(
        jsonb_build_object(
          'description', trim(p_description),
          'source_provider', p_source_provider,
          'source_event_id', p_source_event_id,
          'lines', p_lines
        )::text,
        'UTF8'
      ),
      'sha256'
    ),
    'hex'
  );

  insert into public.financial_journal_entries
    (idempotency_key, source_provider, source_event_id, description, payload_hash)
  values
    (trim(p_idempotency_key), nullif(trim(p_source_provider), ''),
     nullif(trim(p_source_event_id), ''), trim(p_description), v_payload_hash)
  on conflict (idempotency_key) do nothing
  returning id into v_entry_id;

  if v_entry_id is null then
    select id, payload_hash
      into v_entry_id, v_existing_hash
    from public.financial_journal_entries
    where idempotency_key = trim(p_idempotency_key)
    for update;

    if v_existing_hash is distinct from v_payload_hash then
      raise exception 'Idempotency key was already used with different journal data';
    end if;
    return v_entry_id;
  end if;

  insert into public.financial_journal_lines
    (journal_entry_id, account_code, side, amount_kobo, memo)
  select
    v_entry_id, x.account_code, x.side, x.amount_kobo, x.memo
  from jsonb_to_recordset(p_lines)
    as x(account_code text, side text, amount_kobo bigint, memo text);

  return v_entry_id;
exception
  when unique_violation then
    raise exception 'Journal source event or idempotency key has already been posted';
end;
$$;

revoke all on function public.post_financial_journal(text,text,jsonb,text,text)
  from public, anon, authenticated, service_role;
grant execute on function public.post_financial_journal(text,text,jsonb,text,text)
  to service_role;

-- Views use invoker permissions so underlying RLS remains effective.
create or replace view public.financial_account_balances
with (security_invoker = true)
as
select
  a.code,
  a.name,
  a.account_class,
  a.normal_side,
  coalesce(sum(
    case when l.side = a.normal_side then l.amount_kobo else -l.amount_kobo end
  ), 0)::numeric as balance_kobo
from public.financial_accounts a
left join public.financial_journal_lines l on l.account_code = a.code
where a.enabled
group by a.code, a.name, a.account_class, a.normal_side;

create or replace view public.owner_financial_summary
with (security_invoker = true)
as
with balances as (
  select
    a.account_class,
    a.code,
    coalesce(sum(
      case when l.side = a.normal_side then l.amount_kobo else -l.amount_kobo end
    ), 0)::numeric as balance_kobo
  from public.financial_accounts a
  left join public.financial_journal_lines l on l.account_code = a.code
  where a.enabled
  group by a.account_class, a.code, a.normal_side
)
select
  coalesce(sum(balance_kobo) filter (where code = 'service_revenue'), 0) as gross_service_revenue_kobo,
  greatest(0, -coalesce(sum(balance_kobo) filter (where code = 'sales_refunds'), 0)) as refunds_and_reversals_kobo,
  coalesce(sum(balance_kobo) filter (where account_class = 'expense'), 0) as operating_and_supplier_costs_kobo,
  (coalesce(sum(balance_kobo) filter (where account_class = 'income'), 0)
    - coalesce(sum(balance_kobo) filter (where account_class = 'expense'), 0)) as net_income_kobo,
  coalesce(sum(balance_kobo) filter (where code = 'cash_provider_clearing'), 0) as provider_clearing_kobo,
  coalesce(sum(balance_kobo) filter (where code = 'cash_bank_available'), 0) as settled_bank_cash_kobo,
  coalesce(sum(balance_kobo) filter (where code = 'cash_restricted_reserve'), 0) as restricted_reserve_kobo,
  coalesce(sum(balance_kobo) filter (where code = 'supplier_prepaid_balance'), 0) as supplier_prepaid_kobo,
  coalesce(sum(balance_kobo) filter (where code in ('customer_refunds_payable','supplier_payables','payouts_payable','customer_wallet_liability')), 0) as outstanding_obligations_kobo,
  greatest(
    0,
    coalesce(sum(balance_kobo) filter (where code = 'cash_bank_available'), 0)
    - coalesce(sum(balance_kobo) filter (where code in ('customer_refunds_payable','supplier_payables','payouts_payable','customer_wallet_liability')), 0)
  ) as estimated_available_bank_cash_kobo
from balances;

grant select on public.financial_account_balances, public.owner_financial_summary to authenticated;

-- IMPORTANT: the available-cash figure is an accounting estimate from posted
-- entries, not a bank/provider live balance. Reconcile against verified statements
-- and provider settlement records before authorising any withdrawal.

-- Daily posted activity for owner/finance reporting. Unposted estimates and
-- unverified provider events never appear in these totals.
create or replace view public.owner_financial_daily_summary
with (security_invoker = true)
as
select
  (e.posted_at at time zone 'Africa/Lagos')::date as business_date,
  coalesce(sum(case when a.code = 'service_revenue' and l.side = 'credit' then l.amount_kobo
                    when a.code = 'service_revenue' and l.side = 'debit' then -l.amount_kobo else 0 end), 0)::numeric as service_revenue_kobo,
  greatest(0, coalesce(sum(case when a.code = 'sales_refunds' and l.side = 'debit' then l.amount_kobo
                                when a.code = 'sales_refunds' and l.side = 'credit' then -l.amount_kobo else 0 end), 0))::numeric as refunds_kobo,
  coalesce(sum(case when a.account_class = 'expense' and l.side = 'debit' then l.amount_kobo
                    when a.account_class = 'expense' and l.side = 'credit' then -l.amount_kobo else 0 end), 0)::numeric as expenses_kobo
from public.financial_journal_entries e
join public.financial_journal_lines l on l.journal_entry_id = e.id
join public.financial_accounts a on a.code = l.account_code
group by (e.posted_at at time zone 'Africa/Lagos')::date;

grant select on public.owner_financial_daily_summary to authenticated;


create or replace view public.owner_financial_monthly_summary
with (security_invoker = true)
as
select
  date_trunc('month', e.posted_at at time zone 'Africa/Lagos')::date as business_month,
  coalesce(sum(case when a.code = 'service_revenue' and l.side = 'credit' then l.amount_kobo
                    when a.code = 'service_revenue' and l.side = 'debit' then -l.amount_kobo else 0 end), 0)::numeric as service_revenue_kobo,
  greatest(0, coalesce(sum(case when a.code = 'sales_refunds' and l.side = 'debit' then l.amount_kobo
                                when a.code = 'sales_refunds' and l.side = 'credit' then -l.amount_kobo else 0 end), 0))::numeric as refunds_kobo,
  coalesce(sum(case when a.account_class = 'expense' and l.side = 'debit' then l.amount_kobo
                    when a.account_class = 'expense' and l.side = 'credit' then -l.amount_kobo else 0 end), 0)::numeric as expenses_kobo,
  (
    coalesce(sum(case when a.code = 'service_revenue' and l.side = 'credit' then l.amount_kobo
                      when a.code = 'service_revenue' and l.side = 'debit' then -l.amount_kobo else 0 end), 0)
    - greatest(0, coalesce(sum(case when a.code = 'sales_refunds' and l.side = 'debit' then l.amount_kobo
                                    when a.code = 'sales_refunds' and l.side = 'credit' then -l.amount_kobo else 0 end), 0))
    - coalesce(sum(case when a.account_class = 'expense' and l.side = 'debit' then l.amount_kobo
                        when a.account_class = 'expense' and l.side = 'credit' then -l.amount_kobo else 0 end), 0)
  )::numeric as net_profit_kobo
from public.financial_journal_entries e
join public.financial_journal_lines l on l.journal_entry_id = e.id
join public.financial_accounts a on a.code = l.account_code
group by date_trunc('month', e.posted_at at time zone 'Africa/Lagos')::date;

grant select on public.owner_financial_monthly_summary to authenticated;
