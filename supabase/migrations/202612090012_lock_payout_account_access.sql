-- Payout bank-account records contain sensitive financial identifiers.
-- Until an encrypted server API and managed key lifecycle exist, deny all
-- direct browser access. Keep access restricted to trusted server-side code.
revoke all on table public.payout_accounts from public, anon, authenticated;
grant select, insert, update, delete on table public.payout_accounts to service_role;
