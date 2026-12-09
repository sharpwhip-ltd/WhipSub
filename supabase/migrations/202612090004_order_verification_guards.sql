-- Require independently recorded payment and supplier evidence before
-- an order can enter the successful state. Apply after migrations 001-003.
-- Provider integrations remain disabled until approved and end-to-end tested.

alter table public.orders
  add column payment_provider text,
  add column payment_provider_reference text,
  add column payment_verified_at timestamptz,
  add column supplier_provider text,
  add column supplier_reference text,
  add column supplier_delivered_at timestamptz;

alter table public.orders
  add constraint orders_payment_evidence_complete
  check (
    (payment_provider is null and payment_provider_reference is null and payment_verified_at is null)
    or
    (payment_provider is not null
      and length(trim(payment_provider)) > 0
      and payment_provider_reference is not null
      and length(trim(payment_provider_reference)) > 0
      and payment_verified_at is not null)
  ),
  add constraint orders_supplier_evidence_complete
  check (
    (supplier_provider is null and supplier_reference is null and supplier_delivered_at is null)
    or
    (supplier_provider is not null
      and length(trim(supplier_provider)) > 0
      and supplier_reference is not null
      and length(trim(supplier_reference)) > 0
      and supplier_delivered_at is not null)
  );

create unique index orders_payment_provider_reference_unique
  on public.orders(payment_provider, payment_provider_reference)
  where payment_provider is not null and payment_provider_reference is not null;

create unique index orders_supplier_reference_unique
  on public.orders(supplier_provider, supplier_reference)
  where supplier_provider is not null and supplier_reference is not null;

create or replace function public.require_verified_order_success()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  -- Evidence is write-once: a later update cannot swap provider references
  -- or timestamps after the first trusted server-side verification.
  if tg_op = 'UPDATE' then
    if old.payment_provider is not null and (
      new.payment_provider is distinct from old.payment_provider
      or new.payment_provider_reference is distinct from old.payment_provider_reference
      or new.payment_verified_at is distinct from old.payment_verified_at
    ) then
      raise exception 'Verified payment evidence is immutable';
    end if;
    if old.supplier_provider is not null and (
      new.supplier_provider is distinct from old.supplier_provider
      or new.supplier_reference is distinct from old.supplier_reference
      or new.supplier_delivered_at is distinct from old.supplier_delivered_at
    ) then
      raise exception 'Confirmed supplier delivery evidence is immutable';
    end if;
  end if;

  if new.supplier_delivered_at is not null and new.payment_verified_at is null then
    raise exception 'Supplier delivery cannot be recorded before payment verification';
  end if;

  if new.status = 'successful' then
    if new.payment_provider is null
       or length(trim(new.payment_provider)) = 0
       or new.payment_provider_reference is null
       or length(trim(new.payment_provider_reference)) = 0
       or new.payment_verified_at is null then
      raise exception 'Successful orders require verified payment evidence';
    end if;

    if new.supplier_provider is null
       or length(trim(new.supplier_provider)) = 0
       or new.supplier_reference is null
       or length(trim(new.supplier_reference)) = 0
       or new.supplier_delivered_at is null then
      raise exception 'Successful orders require confirmed supplier delivery evidence';
    end if;

  end if;

  return new;
end;
$$;

revoke all on function public.require_verified_order_success() from public, anon, authenticated;

create trigger orders_require_verified_success
before insert or update on public.orders
for each row execute function public.require_verified_order_success();


-- Record security-relevant order transitions without storing raw payment data.
-- The trigger runs with a fixed search_path and clients have no audit write policy.
create or replace function public.audit_verified_order_changes()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  event_action text;
begin
  if tg_op = 'INSERT' then
    event_action := 'order_created';
  elsif old.status is distinct from new.status then
    event_action := 'order_status_changed';
  elsif old.payment_verified_at is distinct from new.payment_verified_at then
    event_action := 'payment_verified';
  elsif old.supplier_delivered_at is distinct from new.supplier_delivered_at then
    event_action := 'supplier_delivery_confirmed';
  else
    return new;
  end if;

  insert into public.audit_logs(actor_user_id, action, entity_type, entity_id, details)
  values (
    auth.uid(),
    event_action,
    'order',
    new.id::text,
    jsonb_build_object(
      'status', new.status,
      'payment_provider', new.payment_provider,
      'payment_reference_present', new.payment_provider_reference is not null,
      'payment_verified_at', new.payment_verified_at,
      'supplier_provider', new.supplier_provider,
      'supplier_reference_present', new.supplier_reference is not null,
      'supplier_delivered_at', new.supplier_delivered_at
    )
  );

  return new;
end;
$$;

revoke all on function public.audit_verified_order_changes() from public, anon, authenticated;

create trigger orders_audit_verified_changes
after insert or update on public.orders
for each row execute function public.audit_verified_order_changes();

-- Strengthen receipt creation as well: a legacy successful status alone is
-- no longer sufficient evidence for a customer receipt.
create or replace function public.validate_customer_receipt_order()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  linked_order public.orders%rowtype;
begin
  select * into linked_order
  from public.orders
  where id = new.order_id;

  if not found then
    raise exception 'Receipt order does not exist';
  end if;

  if linked_order.status <> 'successful'
     or linked_order.payment_verified_at is null
     or linked_order.supplier_delivered_at is null
     or linked_order.payment_provider_reference is null
     or linked_order.supplier_reference is null then
    raise exception 'A receipt requires verified payment and confirmed supplier delivery';
  end if;

  if linked_order.user_id <> new.user_id
     or linked_order.service_type <> new.service_type
     or linked_order.amount_kobo <> new.amount_kobo
     or linked_order.customer_reference <> new.customer_reference
     or linked_order.supplier_reference <> new.supplier_reference then
    raise exception 'Receipt details do not match the verified linked order';
  end if;

  if length(trim(new.supplier_reference)) = 0 then
    raise exception 'Supplier delivery reference is required';
  end if;

  return new;
end;
$$;

revoke all on function public.validate_customer_receipt_order() from public, anon, authenticated;
grant execute on function public.validate_customer_receipt_order() to service_role;
