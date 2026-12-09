-- Customer receipts are created only by trusted server-side code after
-- payment verification AND supplier delivery confirmation.
-- Apply this as a NEW migration; do not rerun the original core migration.

create table public.customer_receipts (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete restrict,
  user_id uuid not null references public.profiles(id) on delete restrict,
  receipt_number text not null unique default (
    'WS-' || upper(substr(encode(gen_random_bytes(8), 'hex'), 1, 12))
  ),
  service_type public.service_type not null,
  amount_kobo bigint not null check (amount_kobo > 0),
  customer_reference text not null,
  supplier_reference text not null,
  delivered_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index customer_receipts_user_delivered_idx
  on public.customer_receipts(user_id, delivered_at desc);

alter table public.customer_receipts enable row level security;

create policy "customer reads own delivered receipts"
  on public.customer_receipts
  for select
  to authenticated
  using (auth.uid() = user_id);

revoke all on public.customer_receipts from anon, authenticated;
grant select on public.customer_receipts to authenticated;

create or replace function public.validate_customer_receipt_order()
returns trigger
language plpgsql
security definer
set search_path = public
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

  if linked_order.status <> 'successful' then
    raise exception 'A receipt can only be created for a successful delivered order';
  end if;

  if linked_order.user_id <> new.user_id
     or linked_order.service_type <> new.service_type
     or linked_order.amount_kobo <> new.amount_kobo
     or linked_order.customer_reference <> new.customer_reference then
    raise exception 'Receipt details do not match the linked order';
  end if;

  if length(trim(new.supplier_reference)) = 0 then
    raise exception 'Supplier delivery reference is required';
  end if;

  return new;
end;
$$;

revoke all on function public.validate_customer_receipt_order() from public, anon, authenticated;

grant execute on function public.validate_customer_receipt_order() to service_role;

create trigger validate_customer_receipt_order_before_insert
before insert on public.customer_receipts
for each row execute function public.validate_customer_receipt_order();

-- No client insert/update/delete policies: receipts are written by a trusted
-- server-side function after both payment and supplier status are verified.
