-- Trusted, idempotent receipt creation after independently verified delivery.
-- The caller supplies only the order ID. All receipt fields come from the
-- database order record; clients cannot choose amount, customer or references.

create or replace function public.create_customer_receipt(p_order_id uuid)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  linked_order public.orders%rowtype;
  existing_receipt public.customer_receipts%rowtype;
  new_receipt_id uuid;
begin
  if p_order_id is null then
    raise exception 'An order ID is required';
  end if;

  select * into linked_order
  from public.orders
  where id = p_order_id
  for share;

  if not found then
    raise exception 'Order does not exist';
  end if;

  if linked_order.status <> 'successful'
     or linked_order.payment_provider is null
     or linked_order.payment_provider_reference is null
     or linked_order.payment_verified_at is null
     or linked_order.supplier_provider is null
     or linked_order.supplier_reference is null
     or linked_order.supplier_delivered_at is null then
    raise exception 'Receipt requires verified payment and confirmed supplier delivery';
  end if;

  insert into public.customer_receipts (
    order_id, user_id, service_type, amount_kobo,
    customer_reference, supplier_reference, delivered_at
  )
  values (
    linked_order.id, linked_order.user_id, linked_order.service_type,
    linked_order.amount_kobo, linked_order.customer_reference,
    linked_order.supplier_reference, linked_order.supplier_delivered_at
  )
  on conflict (order_id) do nothing
  returning id into new_receipt_id;

  if new_receipt_id is not null then
    return new_receipt_id;
  end if;

  -- A retry returns the existing receipt only if it still matches the
  -- immutable order evidence. It never rewrites or replaces a receipt.
  select * into existing_receipt
  from public.customer_receipts
  where order_id = linked_order.id;

  if not found
     or existing_receipt.user_id is distinct from linked_order.user_id
     or existing_receipt.service_type is distinct from linked_order.service_type
     or existing_receipt.amount_kobo is distinct from linked_order.amount_kobo
     or existing_receipt.customer_reference is distinct from linked_order.customer_reference
     or existing_receipt.supplier_reference is distinct from linked_order.supplier_reference
     or existing_receipt.delivered_at is distinct from linked_order.supplier_delivered_at then
    raise exception 'Existing receipt does not match the verified order evidence';
  end if;

  return existing_receipt.id;
end;
$$;

revoke all on function public.create_customer_receipt(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.create_customer_receipt(uuid) to service_role;

comment on function public.create_customer_receipt(uuid) is
  'Creates or returns one immutable customer receipt for an order only after verified payment and supplier delivery. Service-role only; caller supplies order ID, all receipt data is read from the order.';
