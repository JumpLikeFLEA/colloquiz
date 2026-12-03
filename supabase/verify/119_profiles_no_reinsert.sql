-- ============================================================
-- supabase/verify/119_profiles_no_reinsert.sql
--
-- OPS-052 full protocol for migration 119. NOT a migration: run as postgres,
-- after 119 is applied. Seeds its own data and ROLLS BACK. A failed assertion
-- aborts with "OPS-052 FAIL: ...". Every denial is paired with a positive
-- control.
--
-- The hole (docs/audits/2026-12-03-C.md, C1): 006 revoked UPDATE on profiles
-- but left INSERT and DELETE granted, and the owner policy's USING clause also
-- admitted an insert. A user deleted their own row and inserted it back with
-- role = 'admin'.
-- ============================================================
BEGIN;

-- Runs p_sql as the user; returns its single text value, or 'ERR:<sqlstate>'.
CREATE FUNCTION pg_temp.as_user(p_user UUID, p_sql TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE v TEXT;
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('role', 'authenticated', true);
  EXECUTE p_sql INTO v;
  PERFORM set_config('role', 'postgres', true);
  RETURN v;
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
  EXECUTE p_sql INTO v;
  PERFORM set_config('role', 'postgres', true);
  RETURN v;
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
    RAISE EXCEPTION 'OPS-052 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

DO $$
DECLARE
  u UUID := gen_random_uuid();  -- a learner with a profile row
  v UUID := gen_random_uuid();  -- a learner whose row is missing
BEGIN
  INSERT INTO auth.users (id, aud, role, email) VALUES
    (u, 'authenticated', 'authenticated', 'u-' || u || '@verify.test'),
    (v, 'authenticated', 'authenticated', 'v-' || v || '@verify.test');

  -- Positive control for the insert path: the signup trigger (SECURITY
  -- DEFINER) still creates the row, as role 'user'.
  PERFORM pg_temp.check_eq('signup trigger created u''s profile as user',
    (SELECT role FROM profiles WHERE id = u), 'user');
  PERFORM pg_temp.check_eq('u can read its own row (positive control)',
    pg_temp.as_user(u, format('SELECT role FROM public.profiles WHERE id = %L', u)), 'user');

  -- (a) an allow-listed column: positive control for the update path.
  PERFORM pg_temp.check_eq('(a) u updates its own city',
    pg_temp.as_user(u, format('UPDATE public.profiles SET city = %L WHERE id = %L RETURNING city', 'Novi Sad', u)),
    'Novi Sad');

  -- (b) role is not in the allow-list (006).
  PERFORM pg_temp.check_eq('(b) u updates its own role',
    pg_temp.as_user(u, format('UPDATE public.profiles SET role = %L WHERE id = %L RETURNING role', 'admin', u)),
    'ERR:42501');

  -- (c) the first half of the hole.
  PERFORM pg_temp.check_eq('(c) u deletes its own profile row',
    pg_temp.as_user(u, format('DELETE FROM public.profiles WHERE id = %L RETURNING id::text', u)),
    'ERR:42501');
  PERFORM pg_temp.check_eq('(c) ...u''s row is still there',
    (SELECT count(*)::text FROM profiles WHERE id = u), '1');

  -- (d) the second half: insert while the row exists (a conflict must not be
  -- what stops it) and while it is missing.
  PERFORM pg_temp.check_eq('(d) u inserts a second row for itself',
    pg_temp.as_user(u, format('INSERT INTO public.profiles (id, role) VALUES (%L, %L) RETURNING role', u, 'admin')),
    'ERR:42501');
  DELETE FROM profiles WHERE id = v;  -- as postgres: v's row is missing
  PERFORM pg_temp.check_eq('(d) v re-inserts its missing row as admin',
    pg_temp.as_user(v, format('INSERT INTO public.profiles (id, role) VALUES (%L, %L) RETURNING role', v, 'admin')),
    'ERR:42501');
  PERFORM pg_temp.check_eq('(d) ...v still has no row',
    (SELECT count(*)::text FROM profiles WHERE id = v), '0');
  PERFORM pg_temp.check_eq('(d) v inserts its missing row as user',
    pg_temp.as_user(v, format('INSERT INTO public.profiles (id) VALUES (%L) RETURNING role', v)),
    'ERR:42501');

  -- anon: no write of either kind.
  PERFORM pg_temp.check_eq('anon inserts a profiles row',
    pg_temp.as_anon(format('INSERT INTO public.profiles (id, role) VALUES (%L, %L) RETURNING role', v, 'admin')),
    'ERR:42501');
  PERFORM pg_temp.check_eq('anon deletes u''s row',
    pg_temp.as_anon(format('DELETE FROM public.profiles WHERE id = %L RETURNING id::text', u)),
    'ERR:42501');

  -- The outcome the hole produced.
  PERFORM pg_temp.check_eq('is_admin(u)', is_admin(u)::text, 'false');
  PERFORM pg_temp.check_eq('u''s role', (SELECT role FROM profiles WHERE id = u), 'user');

  -- delete_my_account (SECURITY DEFINER) still anonymises: it never needed
  -- the caller's DELETE grant.
  PERFORM pg_temp.check_eq('delete_my_account by u: ok',
    pg_temp.as_user(u, 'SELECT (public.delete_my_account())->>''ok'''), 'true');
  PERFORM pg_temp.check_eq('...u''s row is anonymised, not deleted',
    (SELECT (deleted_at IS NOT NULL)::text || '|' || display_name FROM profiles WHERE id = u), 'true|Deleted user');

  RAISE NOTICE 'OPS-052 PASS: 119 full protocol';
END;
$$;

ROLLBACK;
