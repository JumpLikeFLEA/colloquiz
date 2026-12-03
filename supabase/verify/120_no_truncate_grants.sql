-- ============================================================
-- supabase/verify/120_no_truncate_grants.sql
--
-- OPS-053 full protocol for migration 120. NOT a migration: run as postgres,
-- after 120 is applied. Seeds its own data and ROLLS BACK. A failed assertion
-- aborts with "OPS-053 FAIL: ...". Every denial is paired with a positive
-- control.
--
-- What 120 removes: TRUNCATE (which ignores row-level security) held by anon
-- and authenticated on public tables, and anon's table-level UPDATE on
-- profiles. Before 120 this script stops at the first static check (printed
-- FAIL on the local stack, OPS-053).
--
-- notification_preferences is the second table: it held the grant, no foreign
-- key points at it and it has no trigger, so a TRUNCATE that is let through
-- really empties it (profiles is referenced, so an unrefused TRUNCATE there
-- fails with 0A000 instead, which this script also counts as FAIL).
-- ============================================================
BEGIN;

-- Runs p_sql as the user; returns its single text value, or 'ERR:<sqlstate>'.
CREATE FUNCTION pg_temp.as_user(p_user UUID, p_sql TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE v TEXT;
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('role', 'authenticated', true);
  IF p_sql ~* '^\s*truncate' THEN EXECUTE p_sql; v := 'OK';  -- no row to return INTO
  ELSE EXECUTE p_sql INTO v; END IF;
  PERFORM set_config('role', 'postgres', true);
  RETURN coalesce(v, 'OK');
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('role', 'postgres', true);
  RETURN 'ERR:' || SQLSTATE;
END;
$$;

CREATE FUNCTION pg_temp.as_anon(p_sql TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE v TEXT;
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  PERFORM set_config('role', 'anon', true);
  IF p_sql ~* '^\s*truncate' THEN EXECUTE p_sql; v := 'OK';  -- no row to return INTO
  ELSE EXECUTE p_sql INTO v; END IF;
  PERFORM set_config('role', 'postgres', true);
  RETURN coalesce(v, 'OK');
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('role', 'postgres', true);
  RETURN 'ERR:' || SQLSTATE;
END;
$$;

CREATE FUNCTION pg_temp.check_eq(p_label TEXT, p_got TEXT, p_want TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  RAISE NOTICE '% -> got % (want %)', p_label, p_got, p_want;
  IF p_got IS DISTINCT FROM p_want THEN
    RAISE EXCEPTION 'OPS-053 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

DO $$
DECLARE
  u UUID := gen_random_uuid();
  v_profiles TEXT;
  v_prefs TEXT;
BEGIN
  -- ── 0. Static facts ──────────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('public tables where anon or authenticated holds TRUNCATE',
    (SELECT count(*)::text FROM pg_class c CROSS JOIN (VALUES ('anon'), ('authenticated')) r(role)
      WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
        AND has_table_privilege(r.role, c.oid, 'TRUNCATE')), '0');
  PERFORM pg_temp.check_eq('...and the tables are there to be counted (positive control: > 20)',
    ((SELECT count(*) FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p')) > 20)::text,
    'true');
  PERFORM pg_temp.check_eq('...service_role keeps TRUNCATE on profiles (positive control)',
    has_table_privilege('service_role', 'public.profiles', 'TRUNCATE')::text, 'true');
  PERFORM pg_temp.check_eq('anon UPDATE / authenticated UPDATE(city) / authenticated UPDATE(role) on profiles',
    has_table_privilege('anon', 'public.profiles', 'UPDATE')::text || '/' ||
    has_any_column_privilege('anon', 'public.profiles', 'UPDATE')::text || '/' ||
    has_column_privilege('authenticated', 'public.profiles', 'city', 'UPDATE')::text || '/' ||
    has_column_privilege('authenticated', 'public.profiles', 'role', 'UPDATE')::text,
    'false/false/true/false');
  PERFORM pg_temp.check_eq('anon and authenticated keep SELECT on profiles (positive control)',
    has_table_privilege('anon', 'public.profiles', 'SELECT')::text || '/' ||
    has_table_privilege('authenticated', 'public.profiles', 'SELECT')::text, 'true/true');

  -- A table created now, by postgres, as every migration creates one, gets
  -- no TRUNCATE for either role (120's default privileges), but still the
  -- other defaults (positive control: SELECT).
  CREATE TABLE public.v120_probe (id INT);
  PERFORM pg_temp.check_eq('new table: anon TRUNCATE / authenticated TRUNCATE / anon SELECT / authenticated SELECT',
    has_table_privilege('anon', 'public.v120_probe', 'TRUNCATE')::text || '/' ||
    has_table_privilege('authenticated', 'public.v120_probe', 'TRUNCATE')::text || '/' ||
    has_table_privilege('anon', 'public.v120_probe', 'SELECT')::text || '/' ||
    has_table_privilege('authenticated', 'public.v120_probe', 'SELECT')::text,
    'false/false/true/true');
  DROP TABLE public.v120_probe;

  -- ── 1. Seed: rows to protect, so an unchanged count means something ──────
  INSERT INTO auth.users (id, aud, role, email) VALUES
    (u, 'authenticated', 'authenticated', 'u-' || u || '@verify.test');
  INSERT INTO notification_preferences (user_id, event, in_app) VALUES
    (u, 'duel_challenge', false), (u, 'achievement', false);
  v_profiles := (SELECT count(*)::text FROM profiles);
  v_prefs := (SELECT count(*)::text FROM notification_preferences);
  PERFORM pg_temp.check_eq('seeded: u has a profile and 2 preference rows',
    (SELECT count(*)::text FROM profiles WHERE id = u) || '/' ||
    (SELECT count(*)::text FROM notification_preferences WHERE user_id = u), '1/2');

  -- ── 2. TRUNCATE is refused ───────────────────────────────────────────────
  PERFORM pg_temp.check_eq('anon TRUNCATE profiles',
    pg_temp.as_anon('TRUNCATE public.profiles'), 'ERR:42501');
  PERFORM pg_temp.check_eq('anon TRUNCATE notification_preferences',
    pg_temp.as_anon('TRUNCATE public.notification_preferences'), 'ERR:42501');
  PERFORM pg_temp.check_eq('authenticated TRUNCATE profiles',
    pg_temp.as_user(u, 'TRUNCATE public.profiles'), 'ERR:42501');
  PERFORM pg_temp.check_eq('authenticated TRUNCATE notification_preferences',
    pg_temp.as_user(u, 'TRUNCATE public.notification_preferences'), 'ERR:42501');
  PERFORM pg_temp.check_eq('...row counts unchanged (profiles / notification_preferences)',
    (SELECT count(*)::text FROM profiles) || '/' || (SELECT count(*)::text FROM notification_preferences),
    v_profiles || '/' || v_prefs);

  -- u can still read its own preference rows (positive control: the role
  -- reaches the table, so the refusals above are not a missing-table error).
  PERFORM pg_temp.check_eq('u reads its own preference rows',
    pg_temp.as_user(u, format('SELECT count(*)::text FROM public.notification_preferences WHERE user_id = %L', u)), '2');

  -- ── 3. anon cannot UPDATE profiles ───────────────────────────────────────
  PERFORM pg_temp.check_eq('anon UPDATE profiles SET city',
    pg_temp.as_anon(format('UPDATE public.profiles SET city = %L WHERE id = %L RETURNING city', 'Anon', u)),
    'ERR:42501');
  PERFORM pg_temp.check_eq('...u''s city unchanged',
    coalesce((SELECT city FROM profiles WHERE id = u), '<null>'), '<null>');

  -- Positive control: an allow-listed update from the owner's session.
  PERFORM pg_temp.check_eq('authenticated u updates its own city',
    pg_temp.as_user(u, format('UPDATE public.profiles SET city = %L WHERE id = %L RETURNING city', 'Novi Sad', u)),
    'Novi Sad');
  PERFORM pg_temp.check_eq('anon reads profiles (positive control: the role still reaches the table)',
    pg_temp.as_anon('SELECT ''read'' FROM public.profiles LIMIT 0'), 'OK');

  RAISE NOTICE 'OPS-053 PASS: 120 full protocol';
END;
$$;

ROLLBACK;
