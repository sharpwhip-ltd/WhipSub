-- Restore the minimum profile privileges required by the existing owner RLS policies.
grant select, update on table public.profiles to authenticated;
