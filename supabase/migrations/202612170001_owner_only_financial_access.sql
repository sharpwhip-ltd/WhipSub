-- Restrict private owner dashboard financial data to the single designated owner.
-- Existing admin/support roles retain separate operational permissions only.
-- Apply once after owner-access and financial-ledger migrations.

drop policy if exists "owner finance reads wallets" on public.wallets;
create policy "owner only reads wallets" on public.wallets for select to authenticated
  using (public.has_admin_role(array['owner']));

drop policy if exists "owner finance reads wallet ledger" on public.wallet_ledger;
create policy "owner only reads wallet ledger" on public.wallet_ledger for select to authenticated
  using (public.has_admin_role(array['owner']));

drop policy if exists "owner finance reads audit logs" on public.audit_logs;
create policy "owner only reads audit logs" on public.audit_logs for select to authenticated
  using (public.has_admin_role(array['owner']));

drop policy if exists "owner finance reads webhook events" on public.webhook_events;
create policy "owner only reads webhook events" on public.webhook_events for select to authenticated
  using (public.has_admin_role(array['owner']));

drop policy if exists "owner finance reads financial accounts" on public.financial_accounts;
create policy "owner only reads financial accounts" on public.financial_accounts for select to authenticated
  using (public.has_admin_role(array['owner']));

drop policy if exists "owner finance reads financial journal entries" on public.financial_journal_entries;
create policy "owner only reads financial journal entries" on public.financial_journal_entries for select to authenticated
  using (public.has_admin_role(array['owner']));

drop policy if exists "owner finance reads financial journal lines" on public.financial_journal_lines;
create policy "owner only reads financial journal lines" on public.financial_journal_lines for select to authenticated
  using (public.has_admin_role(array['owner']));

drop policy if exists "owner finance reads provider event receipts" on public.provider_event_receipts;
create policy "owner only reads provider event receipts" on public.provider_event_receipts for select to authenticated
  using (public.has_admin_role(array['owner']));

drop policy if exists "owner finance reads finance operations" on public.finance_operations;
create policy "owner only reads finance operations" on public.finance_operations for select to authenticated
  using (public.has_admin_role(array['owner']));

drop policy if exists "staff reads notifications for their role" on public.owner_notifications;
create policy "owner only reads owner notifications" on public.owner_notifications for select to authenticated
  using (recipient_role = 'owner' and public.has_admin_role(array['owner']));

-- Prevent a second account from being assigned the owner role.
create unique index if not exists admin_users_single_owner_only
  on public.admin_users(role) where role = 'owner';
