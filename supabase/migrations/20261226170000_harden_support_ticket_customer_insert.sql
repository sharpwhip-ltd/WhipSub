-- Enforce customer ownership and open-state on support-ticket creation.
-- Browser customers may only create and read their own tickets; support staff
-- retain read access through the existing MFA-protected role policy.

alter policy "customer creates support tickets"
  on public.support_tickets
  with check (
    (select auth.uid()) = user_id
    and status = 'open'
  );

revoke all on table public.support_tickets from public, anon;
grant select, insert on table public.support_tickets to authenticated;
grant all on table public.support_tickets to service_role;
