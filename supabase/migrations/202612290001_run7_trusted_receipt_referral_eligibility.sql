-- RUN 7: trusted receipt creation and referral eligibility foundation.
-- Forward-only migration. Requires the earlier order-verification and receipt
-- migrations to be applied in sequence. This file is NOT applied to production
-- by this change.
--
-- Receipts are minted only from immutable order evidence. Referral qualification
-- records eligibility only; wallet credit is deliberately disabled.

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
  where id = new.order_id
  for key share;

  if not found then
    raise exception 'Receipt order does not exist';
  end if;

  if linked_order.status <> 'successful'
     or linked_order.payment_provider is null
     or length(trim(linked_order.payment_provider)) = 0
     or linked_order.payment_provider_reference is null
     or length(trim(linked_order.payment_provider_reference)) = 0
     or linked_order.payment_verified_at is null
     or linked_order.supplier_provider is null
     or length(trim(linked_order.supplier_provider)) = 0
     or linked_order.supplier_reference is null
     or length(trim(linked_order.supplier_reference)) = 0
     or linked_order.supplier_delivered_at is null
     or linked_order.supplier_delivered_at < linked_order.payment_verified_at then
    raise exception 'Receipt requires verified payment and confirmed supplier delivery';
  end if;

  if linked_order.user_id is distinct from new.user_id
     or linked_order.service_type is distinct from new.service_type
     or linked_order.amount_kobo is distinct from new.amount_kobo
     or linked_order.customer_reference is distinct from new.customer_reference
     or linked_order.supplier_reference is distinct from new.supplier_reference
     or linked_order.supplier_delivered_at is distinct from new.delivered_at then
    raise exception 'Receipt details do not match the verified linked order';
  end if;

  if length(trim(new.supplier_reference)) = 0 then
    raise exception 'Supplier delivery reference is required';
  end if;

  return new;
end;
$$;

revoke all on function public.validate_customer_receipt_order()
  from public, anon, authenticated, service_role;

-- Direct DML is blocked even for the API service role. The SECURITY DEFINER
-- function below is the sole supported receipt-writing entry point.
revoke insert, update, delete on public.customer_receipts
  from public, anon, authenticated, service_role;
grant select on public.customer_receipts to authenticated;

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
     or length(trim(linked_order.payment_provider)) = 0
     or linked_order.payment_provider_reference is null
     or length(trim(linked_order.payment_provider_reference)) = 0
     or linked_order.payment_verified_at is null
     or linked_order.supplier_provider is null
     or length(trim(linked_order.supplier_provider)) = 0
     or linked_order.supplier_reference is null
     or length(trim(linked_order.supplier_reference)) = 0
     or linked_order.supplier_delivered_at is null
     or linked_order.supplier_delivered_at < linked_order.payment_verified_at then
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

  -- Idempotent retry: return the original receipt only when every material
  -- field still matches the immutable order evidence. Never rewrite it.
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
  'Service-role-only, idempotent receipt creation from verified payment and supplier delivery evidence. Does not accept client-supplied receipt details.';

-- Qualification is a separate, non-financial state transition. It never
-- updates wallets or wallet_ledger and it cannot disburse the ₦50 reward.
create or replace function public.qualify_referral_reward(
  p_reward_id uuid,
  p_qualifying_order_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  reward_row public.referral_rewards%rowtype;
  order_row public.orders%rowtype;
begin
  if p_reward_id is null or p_qualifying_order_id is null then
    raise exception 'A referral reward and qualifying order are required';
  end if;

  select * into reward_row
  from public.referral_rewards
  where id = p_reward_id
  for update;

  if not found then
    raise exception 'Referral reward not found';
  end if;

  if reward_row.referrer_user_id = reward_row.referred_user_id then
    raise exception 'Self-referral is not eligible';
  end if;

  if reward_row.status = 'reversed' then
    raise exception 'Reversed referral rewards cannot qualify';
  end if;

  if reward_row.status = 'credited' then
    raise exception 'Credited referral rewards cannot be requalified';
  end if;

  if reward_row.status = 'eligible' then
    if reward_row.qualifying_order_id = p_qualifying_order_id then
      return true;
    end if;
    raise exception 'Referral reward is already qualified to a different order';
  end if;

  select * into order_row
  from public.orders
  where id = p_qualifying_order_id
  for share;

  if not found or order_row.user_id is distinct from reward_row.referred_user_id then
    raise exception 'Qualifying order must belong to the referred customer';
  end if;

  if order_row.status <> 'successful' then
    raise exception 'Qualifying order must be successful';
  end if;

  if order_row.payment_provider is null
     or length(trim(order_row.payment_provider)) = 0
     or order_row.payment_provider_reference is null
     or length(trim(order_row.payment_provider_reference)) = 0
     or order_row.payment_verified_at is null
     or order_row.supplier_provider is null
     or length(trim(order_row.supplier_provider)) = 0
     or order_row.supplier_reference is null
     or length(trim(order_row.supplier_reference)) = 0
     or order_row.supplier_delivered_at is null then
    raise exception 'Qualifying order requires verified payment and supplier delivery evidence';
  end if;

  if order_row.supplier_delivered_at < order_row.payment_verified_at then
    raise exception 'Supplier delivery must not precede payment verification';
  end if;

  update public.referral_rewards
  set status = 'eligible',
      qualifying_order_id = p_qualifying_order_id
  where id = p_reward_id
    and status = 'pending';

  if not found then
    raise exception 'Referral reward state changed; retry qualification';
  end if;

  return true;
end;
$$;

revoke all on function public.qualify_referral_reward(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.qualify_referral_reward(uuid, uuid)
  to service_role;

-- Keep the older wallet-credit routine inert. A separate reviewed release is
-- required before any referral reward can become withdrawable wallet value.
revoke all on function public.credit_referral_reward(uuid, uuid)
  from public, anon, authenticated, service_role;

revoke insert, update, delete on public.referral_rewards
  from public, anon, authenticated, service_role;

grant select on public.referral_rewards to authenticated;

-- Wallet balances and ledger entries are never writable from browser roles.
-- Trusted server functions remain the only supported mutation path.
revoke insert, update, delete on public.wallets
  from public, anon, authenticated;
revoke insert, update, delete on public.wallet_ledger
  from public, anon, authenticated;

comment on function public.qualify_referral_reward(uuid, uuid) is
  'Service-role-only eligibility marker. Requires the referred customer own a successful order with verified payment and supplier delivery evidence. Never credits a wallet.';
comment on function public.credit_referral_reward(uuid, uuid) is
  'Disabled by Run 7. Wallet credit is intentionally unavailable pending separate adult-owner review and financial controls.';
