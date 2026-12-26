-- Trigger-only SECURITY DEFINER functions must not be callable through PostgREST.
revoke all on function public.handle_new_user() from public, anon, authenticated, service_role;
revoke all on function public.rls_auto_enable() from public, anon, authenticated, service_role;
