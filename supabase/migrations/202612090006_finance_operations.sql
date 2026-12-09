-- Audited refund and expense workflow controls.
-- These are request/approval records only; no external money movement is activated.
-- All writes are restricted to trusted server-side functions.

create table public.finance_operations (
  id uuid primary key default gen_random_uuid(),
  operation_type text not null check (operation_type in ('refund','expense')),
  status text not null default 'requested' check (status in ('requested','approved','rejected','settled')),
  amount_kobo bigint not null check (amount_kobo > 0),
  currency text not null default 'NGN' check (currency = 'NGN'),
  related_order_id uuid references public.orders(id) on delete restrict,
  payee_label text not null check (length(trim(payee_label)) between 1 and 160),
  reason text not null check (length(trim(reason)) between 1 and 1000),
  idempotency_key text not null unique check (length(trim(idempotency_key)) between 1 and 200),
  requested_by uuid not null references auth.users(id) on delete restrict,
  reviewed_by uuid references auth.users(id) on delete restrict,
  review_decision text check (review_decision in ('approved','rejected')),
  review_note text check (review_note is null or length(trim(review_note)) <= 1000),
  reviewed_at timestamptz,
  settlement_provider text,
  settlement_reference text,
  settlement_event_receipt_id uuid references public.provider_event_receipts(id) on delete restrict,
  settled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint finance_operation_review_pair check (
    (reviewed_by is null and review_decision is null and reviewed_at is null)
    or (reviewed_by is not null and review_decision is not null and reviewed_at is not null)
  ),
  constraint finance_operation_settlement_pair check (
    (settlement_provider is null and settlement_reference is null and settlement_event_receipt_id is null and settled_at is null)
    or (settlement_provider is not null and length(trim(settlement_provider)) > 0
      and settlement_reference is not null and length(trim(settlement_reference)) > 0
      and settlement_event_receipt_id is not null and settled_at is not null)
  ),
  constraint finance_operation_settled_state check ((status = 'settled') = (settled_at is not null)),
  constraint finance_operation_refund_order check (operation_type <> 'refund' or related_order_id is not null)
);

create unique index finance_operations_settlement_reference_unique
  on public.finance_operations(settlement_provider, settlement_reference)
  where settlement_provider is not null and settlement_reference is not null;
create unique index finance_operations_settlement_event_unique
  on public.finance_operations(settlement_event_receipt_id)
  where settlement_event_receipt_id is not null;
create index finance_operations_status_created_idx
  on public.finance_operations(status, created_at desc);

alter table public.finance_operations enable row level security;
create policy "owner finance reads finance operations"
  on public.finance_operations for select to authenticated
  using (public.has_admin_role(array['owner','finance']));
revoke all on public.finance_operations from public, anon, authenticated, service_role;
grant select on public.finance_operations to authenticated;

create or replace function public.guard_finance_operation_changes()
returns trigger language plpgsql set search_path = pg_catalog, public
as $$
begin
  if new.operation_type is distinct from old.operation_type
     or new.amount_kobo is distinct from old.amount_kobo
     or new.currency is distinct from old.currency
     or new.related_order_id is distinct from old.related_order_id
     or new.payee_label is distinct from old.payee_label
     or new.reason is distinct from old.reason
     or new.idempotency_key is distinct from old.idempotency_key
     or new.requested_by is distinct from old.requested_by
     or new.created_at is distinct from old.created_at then
    raise exception 'Finance operation request details are immutable';
  end if;

  if old.status = 'requested' and new.status in ('approved','rejected') then
    if new.reviewed_by is null or new.review_decision is distinct from new.status
       or new.reviewed_at is null or new.reviewed_by = old.requested_by then
      raise exception 'A different authorised reviewer must approve or reject the request';
    end if;
    if new.settled_at is not null or new.settlement_reference is not null or new.settlement_event_receipt_id is not null then
      raise exception 'A request cannot be settled during review';
    end if;
  elsif old.status = 'approved' and new.status = 'settled' then
    if new.reviewed_by is distinct from old.reviewed_by
       or new.review_decision is distinct from old.review_decision
       or new.reviewed_at is distinct from old.reviewed_at
       or new.settlement_provider is null or new.settlement_reference is null
       or new.settlement_event_receipt_id is null or new.settled_at is null then
      raise exception 'Settlement requires an approved request and verified settlement evidence';
    end if;
  else
    raise exception 'Invalid or immutable finance operation transition';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger finance_operations_guard
before update on public.finance_operations
for each row execute function public.guard_finance_operation_changes();

create or replace function public.create_finance_operation(
  p_operation_type text, p_amount_kobo bigint, p_related_order_id uuid,
  p_payee_label text, p_reason text, p_idempotency_key text, p_actor_user_id uuid
)
returns uuid language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  actor_role text;
  linked_order public.orders%rowtype;
  existing public.finance_operations%rowtype;
  v_refund_total numeric := 0;
  new_id uuid;
begin
  if p_operation_type not in ('refund','expense') or p_amount_kobo is null or p_amount_kobo <= 0
     or p_actor_user_id is null or p_payee_label is null
     or length(trim(p_payee_label)) not between 1 and 160
     or p_reason is null or length(trim(p_reason)) not between 1 and 1000
     or p_idempotency_key is null or length(trim(p_idempotency_key)) not between 1 and 200 then
    raise exception 'Invalid finance operation request';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(trim(p_idempotency_key), 0));
  select * into existing from public.finance_operations where idempotency_key = trim(p_idempotency_key);
  if found then
    if existing.operation_type is distinct from p_operation_type
       or existing.amount_kobo is distinct from p_amount_kobo
       or existing.related_order_id is distinct from p_related_order_id
       or existing.payee_label is distinct from trim(p_payee_label)
       or existing.reason is distinct from trim(p_reason)
       or existing.requested_by is distinct from p_actor_user_id then
      raise exception 'Finance idempotency key was reused with different request data';
    end if;
    return existing.id;
  end if;

  select role into actor_role from public.admin_users where user_id = p_actor_user_id;
  if p_operation_type = 'refund' then
    if p_related_order_id is null then raise exception 'Refund requests require an order'; end if;
    select * into linked_order from public.orders where id = p_related_order_id for update;
    if not found or linked_order.user_id <> p_actor_user_id or linked_order.status <> 'successful' then
      raise exception 'Refund request must relate to the requester''s successful order';
    end if;
    select coalesce(sum(amount_kobo),0) into v_refund_total
    from public.finance_operations
    where related_order_id = p_related_order_id
      and operation_type = 'refund'
      and status in ('requested','approved','settled');
    if v_refund_total + p_amount_kobo > linked_order.amount_kobo then
      raise exception 'Combined refund requests cannot exceed the original order amount';
    end if;
  elsif actor_role is null or actor_role not in ('owner','admin','finance') then
    raise exception 'Only authorised business staff can request an expense';
  end if;

  insert into public.finance_operations(operation_type,amount_kobo,related_order_id,
    payee_label,reason,idempotency_key,requested_by)
  values (p_operation_type,p_amount_kobo,p_related_order_id,trim(p_payee_label),
    trim(p_reason),trim(p_idempotency_key),p_actor_user_id)
  on conflict (idempotency_key) do nothing
  returning id into new_id;

  if new_id is null then
    select * into existing from public.finance_operations where idempotency_key = trim(p_idempotency_key);
    if not found
       or existing.operation_type is distinct from p_operation_type
       or existing.amount_kobo is distinct from p_amount_kobo
       or existing.related_order_id is distinct from p_related_order_id
       or existing.payee_label is distinct from trim(p_payee_label)
       or existing.reason is distinct from trim(p_reason)
       or existing.requested_by is distinct from p_actor_user_id then
      raise exception 'Finance idempotency key was reused with different request data';
    end if;
    return existing.id;
  end if;

  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id,details)
  values (p_actor_user_id,'finance_operation_requested','finance_operation',new_id::text,
    jsonb_build_object('operation_type',p_operation_type,'amount_kobo',p_amount_kobo,
      'related_order_id',p_related_order_id));
  return new_id;
end;
$$;

create or replace function public.review_finance_operation(
  p_operation_id uuid, p_decision text, p_actor_user_id uuid, p_review_note text default null
)
returns boolean language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  op public.finance_operations%rowtype;
  actor_role text;
begin
  if p_operation_id is null or p_actor_user_id is null
     or p_decision not in ('approved','rejected') then
    raise exception 'Invalid finance operation review request';
  end if;
  select role into actor_role from public.admin_users
  where user_id = p_actor_user_id and role in ('owner','finance');
  if actor_role is null then raise exception 'An authorised owner or finance reviewer is required'; end if;

  select * into op from public.finance_operations where id = p_operation_id for update;
  if not found or op.status <> 'requested' then raise exception 'Finance operation is missing or already reviewed'; end if;
  if op.requested_by = p_actor_user_id then raise exception 'The requester cannot review their own operation'; end if;

  update public.finance_operations set status = p_decision, reviewed_by = p_actor_user_id,
    review_decision = p_decision, review_note = nullif(trim(p_review_note),''), reviewed_at = now()
  where id = p_operation_id;

  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id,details)
  values (p_actor_user_id,'finance_operation_' || p_decision,'finance_operation',p_operation_id::text,
    jsonb_build_object('operation_type',op.operation_type,'amount_kobo',op.amount_kobo,
      'related_order_id',op.related_order_id));
  return true;
end;
$$;

create or replace function public.confirm_finance_operation_settlement(
  p_operation_id uuid, p_actor_user_id uuid, p_settlement_event_receipt_id uuid
)
returns boolean language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  op public.finance_operations%rowtype;
  actor_role text;
  verified_event public.provider_event_receipts%rowtype;
begin
  if p_operation_id is null or p_actor_user_id is null or p_settlement_event_receipt_id is null then
    raise exception 'Verified settlement event evidence is required';
  end if;
  select role into actor_role from public.admin_users where user_id = p_actor_user_id and role = 'owner';
  if actor_role is null then raise exception 'Only the authorised business owner can confirm settlement'; end if;

  select * into op from public.finance_operations where id = p_operation_id for update;
  if not found or op.status <> 'approved' then raise exception 'Only an approved operation can be settled'; end if;

  select * into verified_event from public.provider_event_receipts
  where id = p_settlement_event_receipt_id
    and processing_status = 'processed'
    and outcome_code = 'settlement_succeeded'
  for share;
  if not found then raise exception 'A successfully verified provider settlement event is required'; end if;

  update public.finance_operations set status = 'settled', settlement_provider = verified_event.provider,
    settlement_reference = verified_event.event_id,
    settlement_event_receipt_id = verified_event.id, settled_at = now()
  where id = p_operation_id;

  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id,details)
  values (p_actor_user_id,'finance_operation_settled','finance_operation',p_operation_id::text,
    jsonb_build_object('operation_type',op.operation_type,'amount_kobo',op.amount_kobo,
      'settlement_provider',verified_event.provider,'settlement_event_id',verified_event.event_id,
      'settlement_event_receipt_id',verified_event.id));
  return true;
end;
$$;

revoke all on function public.create_finance_operation(text,bigint,uuid,text,text,text,uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.review_finance_operation(uuid,text,uuid,text)
  from public, anon, authenticated, service_role;
revoke all on function public.confirm_finance_operation_settlement(uuid,uuid,uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.create_finance_operation(text,bigint,uuid,text,text,text,uuid) to service_role;
grant execute on function public.review_finance_operation(uuid,text,uuid,text) to service_role;
grant execute on function public.confirm_finance_operation_settlement(uuid,uuid,uuid) to service_role;

-- These workflow rows are not ledger postings. A trusted backend must post a
-- balanced, idempotent journal only after independently verified settlement evidence.
