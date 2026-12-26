-- Minimum browser privileges; RLS policies remain the row-level boundary.
grant select on public.service_catalog to anon, authenticated;
grant select on public.orders, public.airtime_cash_requests, public.referral_rewards to authenticated;
grant select, insert on public.support_tickets to authenticated;
grant insert on public.account_deletion_requests to authenticated;
grant select on public.wallets, public.wallet_ledger, public.audit_logs, public.webhook_events to authenticated;

-- Trusted backend access only. Never expose the service_role key in browser code.
grant all privileges on public.account_deletion_requests, public.admin_users,
  public.airtime_cash_requests, public.audit_logs, public.guest_sessions,
  public.orders, public.owner_notifications, public.profiles, public.referral_codes,
  public.referral_rewards, public.service_catalog, public.support_tickets,
  public.wallets, public.wallet_ledger, public.webhook_events to service_role;

-- Receipts can only be created by trusted server code after delivery verification.
grant select, insert on public.customer_receipts to service_role;

-- Payout account data remains inaccessible until actual encryption and key management exist.
notify pgrst, 'reload schema';
