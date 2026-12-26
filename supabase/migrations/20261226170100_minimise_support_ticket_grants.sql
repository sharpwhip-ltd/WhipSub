-- Keep support-ticket browser privileges to the two operations protected
-- by customer-specific RLS policies. Staff workflows remain service-side.
revoke all on table public.support_tickets from public, anon, authenticated;
grant select, insert on table public.support_tickets to authenticated;
grant all on table public.support_tickets to service_role;
