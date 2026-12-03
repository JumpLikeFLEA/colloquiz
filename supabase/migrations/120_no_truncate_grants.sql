-- ============================================================
-- 120_no_truncate_grants.sql
--
-- OPS-053. Removes grants nothing should hold. Proposed by OPS-052
-- (docs/decisions/0282, "Left out"); decision in docs/decisions/0283.
--
-- 1. TRUNCATE on public tables, from anon and authenticated. TRUNCATE ignores
--    row-level security. Supabase's default privileges for tables postgres
--    creates in public grant it (pg_default_acl: anon=arwdDxtm/postgres), so
--    every table a migration did not REVOKE ALL on kept it: 21 quiz-era tables
--    on the local stack, 22 on hosted (counts in 0283). PostgREST issues no
--    TRUNCATE, so it was not reachable through the API; a direct database
--    session as either role could empty those tables.
-- 2. Table-level UPDATE on profiles, from anon. 006 revoked it from
--    authenticated only; for anon, only RLS stopped it (auth.uid() is NULL).
--    authenticated keeps its column allow-list (006 and later).
-- 3. Default privileges: tables postgres creates in public from now on do not
--    grant TRUNCATE to anon or authenticated. The other defaults are unchanged.
--    supabase_admin's defaults are not changed here: postgres cannot alter
--    another role's default privileges, and every migration in this repo
--    creates its tables as postgres (0283).
--
-- Nothing truncates as anon or authenticated: no TRUNCATE statement in app/,
-- lib/, scripts/, e2e/ or supabase/, and no database function contains one
-- (OPS-053 audit, 0283). service_role keeps its grants.
--
-- Not destructive: no row is changed, nothing is dropped. Safe to re-apply.
-- ============================================================

REVOKE TRUNCATE ON ALL TABLES IN SCHEMA public FROM anon, authenticated;

REVOKE UPDATE ON public.profiles FROM anon;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE TRUNCATE ON TABLES FROM anon, authenticated;
