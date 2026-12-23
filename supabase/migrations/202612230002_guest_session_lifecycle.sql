-- Harden the 30-minute guest-session lifecycle.
-- Guest tokens are never readable or writable from browser roles. The service
-- role may issue hashed tokens and periodically remove expired sessions.

alter table public.guest_sessions
  add constraint guest_sessions_expiry_after_creation
  check (expires_at > created_at);

create index if not exists guest_sessions_expires_at_idx
  on public.guest_sessions (expires_at);

revoke all on table public.guest_sessions from public, anon, authenticated;
grant all on table public.guest_sessions to service_role;

create or replace function public.purge_expired_guest_sessions()
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  removed_count integer;
begin
  delete from public.guest_sessions
  where expires_at <= now();

  get diagnostics removed_count = row_count;
  return removed_count;
end;
$$;

revoke all on function public.purge_expired_guest_sessions()
  from public, anon, authenticated;
grant execute on function public.purge_expired_guest_sessions()
  to service_role;

comment on function public.purge_expired_guest_sessions() is
  'Deletes expired guest-session token hashes. Service-role only; returns the number of removed rows.';
