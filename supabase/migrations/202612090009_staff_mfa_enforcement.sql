-- Require verified multi-factor authentication for every privileged staff role.
-- Supabase Auth places the achieved assurance level in the signed JWT "aal" claim.
-- This protects RLS-backed reads even if a caller bypasses the website UI.

create or replace function public.has_admin_role(required_roles text[])
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
  select
    coalesce((select auth.jwt() ->> 'aal') = 'aal2', false)
    and exists (
      select 1
      from public.admin_users au
      where au.user_id = (select auth.uid())
        and au.role = any(required_roles)
    );
$$;

revoke all on function public.has_admin_role(text[]) from public, anon;
grant execute on function public.has_admin_role(text[]) to authenticated;

comment on function public.has_admin_role(text[]) is
  'Returns true only when the signed-in identity has a listed staff role and its verified Supabase JWT assurance level is AAL2.';
