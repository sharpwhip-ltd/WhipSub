-- Private customer support replies.
-- Customers may read replies only for their own tickets. Only MFA/AAL2
-- owner/admin/support roles may read the queue and insert staff replies.
begin;
create table public.support_ticket_replies (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  author_user_id uuid not null references auth.users(id) on delete restrict,
  message text not null check (char_length(btrim(message)) between 10 and 4000),
  created_at timestamptz not null default now()
);
create index support_ticket_replies_ticket_created_idx
  on public.support_ticket_replies (ticket_id, created_at);
alter table public.support_ticket_replies enable row level security;
revoke all on table public.support_ticket_replies from public, anon, authenticated;
grant select, insert on table public.support_ticket_replies to authenticated;
grant all on table public.support_ticket_replies to service_role;
create policy "customers read replies on own support tickets"
  on public.support_ticket_replies for select to authenticated
  using (exists (
    select 1 from public.support_tickets t
    where t.id = ticket_id and t.user_id = (select auth.uid())
  ));
create policy "aal2 staff read support ticket replies"
  on public.support_ticket_replies for select to authenticated
  using (public.has_admin_role(array['owner','admin','support']::text[]));
create policy "aal2 support staff insert replies"
  on public.support_ticket_replies for insert to authenticated
  with check (
    author_user_id = (select auth.uid())
    and public.has_admin_role(array['owner','admin','support']::text[])
  );
commit;
