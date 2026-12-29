-- Remove browser-role table powers that are never needed by the WhipSub client.
-- Ordinary SELECT/INSERT/UPDATE grants and RLS policies are unchanged.
-- service_role is deliberately unchanged and must remain server-only.
--
-- PostgreSQL 17 adds MAINTAIN to the table privilege set. Supabase's current
-- defaults grant it to browser roles on existing and newly created public tables.

REVOKE MAINTAIN, TRUNCATE, TRIGGER, REFERENCES
ON ALL TABLES IN SCHEMA public
FROM PUBLIC, anon, authenticated;

-- All current public tables are owned by postgres. Keep future tables created
-- by that role from inheriting these unnecessary browser-role privileges.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
REVOKE MAINTAIN, TRUNCATE, TRIGGER, REFERENCES ON TABLES
FROM PUBLIC, anon, authenticated;
