-- Evaluate auth.uid() once per statement while preserving owner isolation.
drop policy if exists "customer requests deletion" on public.account_deletion_requests;
create policy "customer requests deletion" on public.account_deletion_requests for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "customer reads own airtime cash requests" on public.airtime_cash_requests;
create policy "customer reads own airtime cash requests" on public.airtime_cash_requests for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "customer reads own delivered receipts" on public.customer_receipts;
create policy "customer reads own delivered receipts" on public.customer_receipts for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "customer reads own orders" on public.orders;
create policy "customer reads own orders" on public.orders for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "customer reads own payout accounts" on public.payout_accounts;
create policy "customer reads own payout accounts" on public.payout_accounts for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "profile owner reads own profile" on public.profiles;
create policy "profile owner reads own profile" on public.profiles for select to authenticated using ((select auth.uid()) = id);
drop policy if exists "profile owner updates own profile" on public.profiles;
create policy "profile owner updates own profile" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
drop policy if exists "customers read their own referral code" on public.referral_codes;
create policy "customers read their own referral code" on public.referral_codes for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "customer reads own rewards" on public.referral_rewards;
create policy "customer reads own rewards" on public.referral_rewards for select to authenticated using ((select auth.uid()) = referrer_user_id or (select auth.uid()) = referred_user_id);
drop policy if exists "customer creates support tickets" on public.support_tickets;
create policy "customer creates support tickets" on public.support_tickets for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "customer reads own support tickets" on public.support_tickets;
create policy "customer reads own support tickets" on public.support_tickets for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "ledger owner reads own ledger" on public.wallet_ledger;
create policy "ledger owner reads own ledger" on public.wallet_ledger for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "wallet owner reads own wallet" on public.wallets;
create policy "wallet owner reads own wallet" on public.wallets for select to authenticated using ((select auth.uid()) = user_id);

-- Guest session token hashes are server-only.
drop policy if exists "guest sessions are server only" on public.guest_sessions;
create policy "guest sessions are server only" on public.guest_sessions for all to anon, authenticated using (false) with check (false);
revoke all on public.guest_sessions from public, anon, authenticated;
notify pgrst, 'reload schema';
