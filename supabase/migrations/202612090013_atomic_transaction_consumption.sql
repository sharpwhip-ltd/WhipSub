-- Atomic, server-only consumption of a successfully verified customer confirmation.
-- This does not verify a PIN/passkey itself and does not activate payments.
alter table public.customer_confirmation_challenges
  add column verified_at timestamptz,
  add constraint customer_confirmation_challenge_verification_time
    check (verified_at is null or verified_at >= created_at);

create or replace function public.consume_customer_confirmation(
  p_challenge_id uuid,
  p_user_id uuid,
  p_snapshot_hash text
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  challenge_row public.customer_confirmation_challenges%rowtype;
  existing_order_id uuid;
  new_order_id uuid;
  snapshot_service public.service_type;
  snapshot_catalog_id uuid;
  snapshot_amount bigint;
  snapshot_reference text;
  snapshot_idempotency text;
  catalogue_row public.service_catalog%rowtype;
begin
  if p_challenge_id is null or p_user_id is null
     or p_snapshot_hash is null
     or p_snapshot_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid transaction confirmation';
  end if;

  select * into challenge_row
  from public.customer_confirmation_challenges
  where id = p_challenge_id and user_id = p_user_id
  for update;

  if not found then
    raise exception 'Transaction confirmation unavailable';
  end if;

  if challenge_row.consumed_at is not null then
    select id into existing_order_id
    from public.orders
    where user_id = p_user_id
      and idempotency_key = challenge_row.idempotency_key;
    if existing_order_id is not null
       and challenge_row.snapshot_hash = p_snapshot_hash then
      return existing_order_id;
    end if;
    raise exception 'Transaction confirmation already used';
  end if;

  if challenge_row.verified_at is null
     or challenge_row.verified_at < challenge_row.created_at
     or challenge_row.verified_at > challenge_row.expires_at
     or challenge_row.expires_at <= now()
     or challenge_row.snapshot_hash <> p_snapshot_hash then
    raise exception 'Transaction confirmation is not verified or has expired';
  end if;

  begin
    snapshot_service := (challenge_row.order_snapshot->>'service_type')::public.service_type;
    snapshot_catalog_id := (challenge_row.order_snapshot->>'catalog_item_id')::uuid;
    snapshot_amount := (challenge_row.order_snapshot->>'amount_kobo')::bigint;
  exception when others then
    raise exception 'Transaction review is invalid';
  end;

  snapshot_reference := challenge_row.order_snapshot->>'customer_reference';
  snapshot_idempotency := challenge_row.order_snapshot->>'idempotency_key';

  if snapshot_service is null
     or snapshot_reference is null or length(trim(snapshot_reference)) = 0
     or snapshot_amount is null or snapshot_amount <= 0
     or snapshot_catalog_id is null
     or snapshot_idempotency is distinct from challenge_row.idempotency_key then
    raise exception 'Transaction review is incomplete';
  end if;

  select * into catalogue_row
  from public.service_catalog
  where id = snapshot_catalog_id
  for share;

  if not found or not catalogue_row.active
     or catalogue_row.service_type <> snapshot_service
     or catalogue_row.selling_price_kobo <> snapshot_amount then
    raise exception 'Service price or availability has changed';
  end if;

  insert into public.orders (
    user_id, service_type, catalog_item_id, customer_reference,
    amount_kobo, status, idempotency_key
  ) values (
    p_user_id, snapshot_service, snapshot_catalog_id, snapshot_reference,
    snapshot_amount, 'awaiting_payment', challenge_row.idempotency_key
  )
  returning id into new_order_id;

  update public.customer_confirmation_challenges
  set consumed_at = now()
  where id = p_challenge_id and consumed_at is null;

  if not found then
    raise exception 'Transaction confirmation already used';
  end if;

  return new_order_id;
end;
$$;

revoke all on function public.consume_customer_confirmation(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.consume_customer_confirmation(uuid, uuid, text)
  to service_role;

comment on function public.consume_customer_confirmation(uuid, uuid, text) is
  'Atomically consumes a server-verified, unexpired, order-bound challenge and creates one pending-payment order. PIN/passkey verification and payment remain separate gates.';
