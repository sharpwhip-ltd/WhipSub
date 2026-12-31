-- Remove browser-role table powers that are never needed by the WhipSub client.
-- Ordinary SELECT/INSERT/UPDATE grants and RLS policies are unchanged.
-- service_role is deliberately unchanged and must remain server-only.
--
-- PostgreSQL 17 introduced MAINTAIN. Keep this migration compatible with
-- PostgreSQL 15 local Supabase test stacks while revoking it on PostgreSQL 17+.

DO $$
BEGIN
  EXECUTE 'REVOKE TRUNCATE, TRIGGER, REFERENCES ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated';
  EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE TRUNCATE, TRIGGER, REFERENCES ON TABLES FROM PUBLIC, anon, authenticated';

  IF current_setting('server_version_num')::integer >= 170000 THEN
    EXECUTE 'REVOKE MAINTAIN ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated';
    EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE MAINTAIN ON TABLES FROM PUBLIC, anon, authenticated';
  END IF;
END
$$;
