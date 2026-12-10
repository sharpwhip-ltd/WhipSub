-- Secure role checks and private owner notifications.
-- Apply once as a new migration after reviewing the SQL; never rerun older migrations.

create or replace function public.has_admin_role(required_roles text[])
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
  select exists (
    select 1
    from public.admin_users au
    where au.user_id = (select auth.uid())
      and au.role = any(required_roles)
  );
$$;

revoke all on function public.has_admin_role(text[]) from public, anon;
grant execute on function public.has_admin_role(text[]) to authenticated;

-- Permit role self-read; RLS below limits rows to the signed-in user.
grant select on public.admin_users to authenticated;

-- Admin identities are readable only by the signed-in identity itself.
create policy "admin reads own role"
  on public.admin_users
  for select
  to authenticated
  using (user_id = (select auth.uid()));

-- Operational and financial reads are separated by role.
create policy "privileged staff reads orders"
  on public.orders
  for select
  to authenticated
  using (public.has_admin_role(array['owner','admin','support','finance']));

create policy "owner finance reads wallets"
  on public.wallets
  for select
  to authenticated
  using (public.has_admin_role(array['owner','finance']));

create policy "owner finance reads wallet ledger"
  on public.wallet_ledger
  for select
  to authenticated
  using (public.has_admin_role(array['owner','finance']));

create policy "owner finance reads audit logs"
  on public.audit_logs
  for select
  to authenticated
  using (public.has_admin_role(array['owner','finance']));

create policy "owner finance reads webhook events"
  on public.webhook_events
  for select
  to authenticated
  using (public.has_admin_role(array['owner','finance']));

create policy "owner admin support reads support tickets"
  on public.support_tickets
  for select
  to authenticated
  using (public.has_admin_role(array['owner','admin','support']));

-- Do not expose payout_accounts here: the current column named
-- account_number_encrypted is plain text and is not safe for dashboard reads.

create table public.owner_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_role text not null
    check (recipient_role in ('owner','admin','support','finance')),
  category text not null
    check (category in ('payment','order','supplier','refund','payout','security','system')),
  severity text not null default 'info'
    check (severity in ('info','warning','critical')),
  title text not null check (length(trim(title)) between 1 and 160),
  message text not null check (length(trim(message)) between 1 and 2000),
  source_provider text,
  source_event_id text,
  verified boolean not null default false,
  amount_kobo bigint check (amount_kobo is null or amount_kobo >= 0),
  currency text not null default 'NGN' check (currency = 'NGN'),
  related_order_id uuid references public.orders(id) on delete set null,
  dedupe_key text unique,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint owner_notifications_source_pair_check
    check ((source_provider is null) = (source_event_id is null))
);

create unique index owner_notifications_source_role_unique
  on public.owner_notifications(source_provider, source_event_id, recipient_role)
  where source_provider is not null and source_event_id is not null;

create index owner_notifications_role_created_idx
  on public.owner_notifications(recipient_role, created_at desc);

alter table public.owner_notifications enable row level security;

create policy "staff reads notifications for their role"
  on public.owner_notifications
  for select
  to authenticated
  using (
    public.has_admin_role(array['owner'])
    or (
      recipient_role = 'admin'
      and public.has_admin_role(array['admin'])
    )
    or (
      recipient_role = 'support'
      and public.has_admin_role(array['support'])
    )
    or (
      recipient_role = 'finance'
      and public.has_admin_role(array['finance'])
    )
  );

revoke all on public.owner_notifications from anon, authenticated;
grant select on public.owner_notifications to authenticated;
grant select, insert, update on public.owner_notifications to service_role;

-- No authenticated insert/update/delete policies: only trusted server-side
-- functions may create or update notifications from verified provider events.
