-- Server-only, idempotent referral reward qualification and wallet credit.
-- The reward is credited only after a real order reaches successful status.
-- This migration does not activate payment collection or supplier fulfilment.

create or replace function public.credit_referral_reward(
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
  reward_reference text;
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

  reward_reference := 'referral-reward:' || reward_row.id::text;

  if reward_row.status = 'credited' then
    if reward_row.qualifying_order_id = p_qualifying_order_id
       and exists (
         select 1 from public.wallet_ledger
         where reference = reward_reference
           and user_id = reward_row.referrer_user_id
           and direction = 'credit'
           and amount_kobo = 5000
       ) then
      return true;
    end if;
    raise exception 'Referral reward was already credited';
  end if;

  if reward_row.status = 'reversed' then
    raise exception 'Reversed referral rewards cannot be credited';
  end if;

  select * into order_row
  from public.orders
  where id = p_qualifying_order_id
  for share;

  if not found
     or order_row.user_id <> reward_row.referred_user_id
     or order_row.status <> 'successful' then
    raise exception 'A successful order from the referred customer is required';
  end if;

  if exists (select 1 from public.wallet_ledger where reference = reward_reference) then
    raise exception 'Referral reward ledger entry already exists';
  end if;

  update public.wallets
  set balance_kobo = balance_kobo + 5000,
      updated_at = now()
  where user_id = reward_row.referrer_user_id;

  if not found then
    raise exception 'Referrer wallet is unavailable';
  end if;

  insert into public.wallet_ledger
    (user_id, direction, amount_kobo, reference, description)
  values
    (reward_row.referrer_user_id, 'credit', 5000, reward_reference,
     'Referral reward for a successfully completed customer order');

  update public.referral_rewards
  set status = 'credited',
      qualifying_order_id = p_qualifying_order_id
  where id = reward_row.id;

  return true;
end;
$$;

revoke all on function public.credit_referral_reward(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.credit_referral_reward(uuid, uuid)
  to service_role;

comment on function public.credit_referral_reward(uuid, uuid) is
  'Atomically credits the fixed NGN 50 referral reward once, and only after the referred customer has a successful order. Service-role only.';
