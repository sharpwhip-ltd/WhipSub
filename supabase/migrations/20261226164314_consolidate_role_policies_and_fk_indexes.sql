-- Keep the owner-role helper invoker-safe; admin_users RLS permits only the caller's own role row.
create or replace function public.has_admin_role(required_roles text[])
returns boolean language sql stable security invoker
set search_path = pg_catalog, public, auth
as $$
  select exists (
    select 1 from public.admin_users au
    where au.user_id = (select auth.uid())
      and au.role = any(required_roles)
  );
$$;
revoke all on function public.has_admin_role(text[]) from public, anon;
grant execute on function public.has_admin_role(text[]) to authenticated;

-- Combine customer and staff reads into one permissive policy per table/action.
drop policy if exists "privileged staff reads orders" on public.orders;
drop policy if exists "customer reads own orders" on public.orders;
create policy "customer and privileged staff read orders" on public.orders for select to authenticated
using ((select auth.uid()) = user_id or public.has_admin_role(array['owner','admin','support','finance']));

drop policy if exists "owner admin support reads support tickets" on public.support_tickets;
drop policy if exists "customer reads own support tickets" on public.support_tickets;
create policy "customer and support staff read support tickets" on public.support_tickets for select to authenticated
using ((select auth.uid()) = user_id or public.has_admin_role(array['owner','admin','support']));

drop policy if exists "owner finance reads wallets" on public.wallets;
drop policy if exists "wallet owner reads own wallet" on public.wallets;
create policy "customer and finance staff read wallets" on public.wallets for select to authenticated
using ((select auth.uid()) = user_id or public.has_admin_role(array['owner','finance']));

drop policy if exists "owner finance reads wallet ledger" on public.wallet_ledger;
drop policy if exists "ledger owner reads own ledger" on public.wallet_ledger;
create policy "customer and finance staff read wallet ledger" on public.wallet_ledger for select to authenticated
using ((select auth.uid()) = user_id or public.has_admin_role(array['owner','finance']));

create index if not exists account_deletion_requests_user_id_idx on public.account_deletion_requests(user_id);
create index if not exists airtime_cash_requests_user_id_idx on public.airtime_cash_requests(user_id);
create index if not exists orders_catalog_item_id_idx on public.orders(catalog_item_id);
create index if not exists owner_notifications_related_order_id_idx on public.owner_notifications(related_order_id);
create index if not exists payout_accounts_user_id_idx on public.payout_accounts(user_id);
create index if not exists referral_rewards_qualifying_order_id_idx on public.referral_rewards(qualifying_order_id);
create index if not exists referral_rewards_referrer_user_id_idx on public.referral_rewards(referrer_user_id);
create index if not exists support_tickets_user_id_idx on public.support_tickets(user_id);
create index if not exists wallet_ledger_user_id_idx on public.wallet_ledger(user_id);
notify pgrst, 'reload schema';
