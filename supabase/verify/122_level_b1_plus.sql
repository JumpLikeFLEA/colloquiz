-- ============================================================
-- supabase/verify/122_level_b1_plus.sql
--
-- Full protocol for migration 122 (B1+ as a course level,
-- docs/decisions/0294). NOT a migration: run as postgres, after 122 is
-- applied. Seeds its own data and ROLLS BACK. A failed assertion aborts with
-- "LEVEL-122 FAIL: ...". Every acceptance of B1+ sits beside a refusal of a
-- near miss ('B1 +', 'b1+') and an existing level (B1) as the positive control.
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

-- Runs p_sql as postgres; returns 'ok', or 'ERR:<sqlstate>'.
CREATE FUNCTION pg_temp.try(p_sql TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RETURN 'ok';
EXCEPTION WHEN OTHERS THEN
  RETURN 'ERR:' || SQLSTATE;
END;
$$;

CREATE FUNCTION pg_temp.check_eq(p_label TEXT, p_got TEXT, p_want TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  RAISE NOTICE '% -> got % (want %)', p_label, p_got, p_want;
  IF p_got IS DISTINCT FROM p_want THEN
    RAISE EXCEPTION 'LEVEL-122 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

DO $$
DECLARE
  a  UUID := gen_random_uuid();  -- an admin
  l  UUID := gen_random_uuid();  -- a learner, no seat
  c  UUID;
BEGIN
  INSERT INTO auth.users (id, aud, role, email) VALUES
    (a, 'authenticated', 'authenticated', 'a-' || a || '@verify.test'),
    (l, 'authenticated', 'authenticated', 'l-' || l || '@verify.test');
  UPDATE profiles SET role = 'admin' WHERE id = a;
  PERFORM pg_temp.check_eq('seed: a is admin', is_admin(a)::text, 'true');

  -- ── courses_level_check ───────────────────────────────────────────
  PERFORM pg_temp.check_eq('insert course B1 (control)',
    pg_temp.try($q$INSERT INTO courses (slug, title, level, status) VALUES ('v122-b1', 't', 'B1', 'draft')$q$), 'ok');
  PERFORM pg_temp.check_eq('insert course B1+',
    pg_temp.try($q$INSERT INTO courses (slug, title, level, status) VALUES ('v122-b1p', 't', 'B1+', 'draft')$q$), 'ok');
  PERFORM pg_temp.check_eq('insert course ''B1 +'' refused',
    pg_temp.try($q$INSERT INTO courses (slug, title, level, status) VALUES ('v122-sp', 't', 'B1 +', 'draft')$q$), 'ERR:23514');
  PERFORM pg_temp.check_eq('insert course ''b1+'' refused',
    pg_temp.try($q$INSERT INTO courses (slug, title, level, status) VALUES ('v122-lc', 't', 'b1+', 'draft')$q$), 'ERR:23514');

  -- ── course_imports_level_check ────────────────────────────────────
  PERFORM pg_temp.check_eq('insert import B1 (control)',
    pg_temp.try(format($q$INSERT INTO course_imports (user_id, format, title, slug, level) VALUES (%L, 'pdf', 't', 'v122-i1', 'B1')$q$, a)), 'ok');
  PERFORM pg_temp.check_eq('insert import B1+',
    pg_temp.try(format($q$INSERT INTO course_imports (user_id, format, title, slug, level) VALUES (%L, 'pdf', 't', 'v122-i2', 'B1+')$q$, a)), 'ok');
  PERFORM pg_temp.check_eq('insert import ''b1+'' refused',
    pg_temp.try(format($q$INSERT INTO course_imports (user_id, format, title, slug, level) VALUES (%L, 'pdf', 't', 'v122-i3', 'b1+')$q$, a)), 'ERR:23514');

  -- ── create_course ─────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('create_course B1 by admin (control)',
    pg_temp.as_user(a, $q$SELECT (create_course('v122-cc1', 'T', 'B1'))->>'ok'$q$), 'true');
  PERFORM pg_temp.check_eq('create_course B1+ by admin',
    pg_temp.as_user(a, $q$SELECT (create_course('v122-cc2', 'T', 'B1+'))->>'ok'$q$), 'true');
  PERFORM pg_temp.check_eq('...stored as B1+',
    (SELECT level FROM courses WHERE slug = 'v122-cc2'), 'B1+');
  PERFORM pg_temp.check_eq('create_course ''B1 +'' refused',
    pg_temp.as_user(a, $q$SELECT (create_course('v122-cc3', 'T', 'B1 +'))->>'error'$q$), 'invalid_level');
  PERFORM pg_temp.check_eq('create_course B1+ by a learner still forbidden',
    pg_temp.as_user(l, $q$SELECT (create_course('v122-cc4', 'T', 'B1+'))->>'error'$q$), 'forbidden');

  -- ── update_course ─────────────────────────────────────────────────
  SELECT id INTO c FROM courses WHERE slug = 'v122-cc1';
  PERFORM pg_temp.check_eq('update_course to B1+ by admin',
    pg_temp.as_user(a, format($q$SELECT (update_course(%L, 'T', NULL, 'B1+', NULL, NULL))->>'ok'$q$, c)), 'true');
  PERFORM pg_temp.check_eq('...stored as B1+',
    (SELECT level FROM courses WHERE id = c), 'B1+');
  PERFORM pg_temp.check_eq('update_course to ''b1+'' refused',
    pg_temp.as_user(a, format($q$SELECT (update_course(%L, 'T', NULL, 'b1+', NULL, NULL))->>'error'$q$, c)), 'invalid_level');
  PERFORM pg_temp.check_eq('update_course back to B2 (control)',
    pg_temp.as_user(a, format($q$SELECT (update_course(%L, 'T', NULL, 'B2', NULL, NULL))->>'ok'$q$, c)), 'true');
  PERFORM pg_temp.check_eq('update_course B1+ by a learner still forbidden',
    pg_temp.as_user(l, format($q$SELECT (update_course(%L, 'T', NULL, 'B1+', NULL, NULL))->>'error'$q$, c)), 'forbidden');

  -- ── course_import_create: the level is checked before the file ────
  -- No storage object exists, so a valid level reaches 'file_missing' and an
  -- invalid one stops at 'invalid_level'. An admin passes _can_import.
  PERFORM pg_temp.check_eq('course_import_create B1+ passes the level check',
    pg_temp.as_user(a, $q$SELECT (course_import_create('x/none.pdf', 'pdf', 'T', 'v122-ic1', 'B1+'))->>'error'$q$), 'file_missing');
  PERFORM pg_temp.check_eq('course_import_create ''b1+'' refused',
    pg_temp.as_user(a, $q$SELECT (course_import_create('x/none.pdf', 'pdf', 'T', 'v122-ic2', 'b1+'))->>'error'$q$), 'invalid_level');

  RAISE NOTICE 'LEVEL-122 PASS: 122 full protocol';
END;
$$;

ROLLBACK;
