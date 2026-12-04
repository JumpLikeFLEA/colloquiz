-- ============================================================
-- supabase/verify/121_lesson_open_race.sql
--
-- Full protocol for migration 121 (record_lesson_open never writes a
-- last_opened_at earlier than the stored one). NOT a migration: run as
-- postgres, after 121 is applied. Seeds its own data and ROLLS BACK. A failed
-- assertion aborts with "121 FAIL: ...". Every denial has a positive control.
--
-- The race itself needs two sessions (see the migration's header). Inside one
-- transaction NOW() is constant, so the losing side of the race is simulated
-- by a stored row whose first_opened_at and last_opened_at are LATER than this
-- transaction's NOW(): the state the late call finds. Against 056's body this
-- case raises 23514 (check_violation); against 121's it succeeds.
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
    RAISE EXCEPTION '121 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

DO $$
DECLARE
  u      UUID := gen_random_uuid();  -- a signed-in learner
  v_c    UUID;
  v_open UUID;  -- lesson open to anyone
  v_paid UUID;  -- lesson that needs a purchase
  v_vo   UUID;
  v_vp   UUID;
  v_call TEXT;
  v_fut  TIMESTAMPTZ := now() + interval '1 hour';
  v_past TIMESTAMPTZ := now() - interval '1 hour';
BEGIN
  INSERT INTO auth.users (id, aud, role, email) VALUES
    (u, 'authenticated', 'authenticated', 'u-' || u || '@verify.test');

  INSERT INTO courses (slug, title, level, status, format, listed, subtitle, cover_image_url)
  VALUES ('v121-c', 'Course 121', 'B1', 'published', 'self_paced', true, 'sub', 'https://example.test/c.png')
  RETURNING id INTO v_c;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level)
  VALUES (v_c, 1, 'Open', 'open', 'anyone') RETURNING id INTO v_open;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level)
  VALUES (v_c, 2, 'Paid', 'paid', 'entitled') RETURNING id INTO v_paid;
  INSERT INTO lesson_versions (lesson_id, document, source)
  VALUES (v_open, '[]'::jsonb, 'editor') RETURNING id INTO v_vo;
  INSERT INTO lesson_versions (lesson_id, document, source)
  VALUES (v_paid, '[]'::jsonb, 'editor') RETURNING id INTO v_vp;
  UPDATE lessons SET published_version_id = v_vo WHERE id = v_open;
  UPDATE lessons SET published_version_id = v_vp WHERE id = v_paid;

  v_call := 'SELECT public.record_lesson_open(%L)::text';

  -- The function's shape is unchanged.
  PERFORM pg_temp.check_eq('SECURITY DEFINER, search_path = public',
    (SELECT prosecdef::text || '|' || array_to_string(proconfig, ',')
       FROM pg_proc WHERE oid = 'public.record_lesson_open(uuid)'::regprocedure),
    'true|search_path=public');
  PERFORM pg_temp.check_eq('EXECUTE: anon / authenticated',
    has_function_privilege('anon', 'public.record_lesson_open(uuid)', 'EXECUTE')::text || '/' ||
    has_function_privilege('authenticated', 'public.record_lesson_open(uuid)', 'EXECUTE')::text,
    'false/true');

  -- Seeded rows, not an empty table.
  PERFORM pg_temp.check_eq('u has no lesson_opens row yet',
    (SELECT count(*)::text FROM lesson_opens WHERE user_id = u), '0');

  -- (1) First open inserts the row (positive control for every denial below).
  PERFORM pg_temp.check_eq('(1) u opens the open lesson',
    pg_temp.as_user(u, format(v_call, v_vo)), '{"ok": true}');
  PERFORM pg_temp.check_eq('(1) ...one row, first = last = now()',
    (SELECT count(*)::text || '|' || (first_opened_at = now())::text || '|' || (last_opened_at = now())::text
       FROM lesson_opens WHERE user_id = u AND lesson_id = v_open GROUP BY first_opened_at, last_opened_at),
    '1|true|true');

  -- (2) A later call moves last_opened_at forward (and leaves first alone).
  UPDATE lesson_opens SET first_opened_at = v_past - interval '1 hour', last_opened_at = v_past
   WHERE user_id = u AND lesson_id = v_open;
  PERFORM pg_temp.check_eq('(2) u opens it again',
    pg_temp.as_user(u, format(v_call, v_vo)), '{"ok": true}');
  PERFORM pg_temp.check_eq('(2) ...last moved from an hour ago to now(), first kept',
    (SELECT (last_opened_at = now())::text || '|' || (first_opened_at = v_past - interval '1 hour')::text
       FROM lesson_opens WHERE user_id = u AND lesson_id = v_open),
    'true|true');

  -- (3) The race: the stored row is newer than this call's NOW() (the other
  -- call inserted it after this one began). 056 raised 23514 here.
  UPDATE lesson_opens SET first_opened_at = v_fut, last_opened_at = v_fut
   WHERE user_id = u AND lesson_id = v_open;
  PERFORM pg_temp.check_eq('(3) u''s late call finds a row from the future',
    pg_temp.as_user(u, format(v_call, v_vo)), '{"ok": true}');
  PERFORM pg_temp.check_eq('(3) ...last kept at the stored value, still >= first',
    (SELECT (last_opened_at = v_fut)::text || '|' || (last_opened_at >= first_opened_at)::text
       FROM lesson_opens WHERE user_id = u AND lesson_id = v_open),
    'true|true');
  PERFORM pg_temp.check_eq('(3) ...no row anywhere violates the check',
    (SELECT count(*)::text FROM lesson_opens WHERE last_opened_at < first_opened_at), '0');

  -- (4) Anonymous: refused, records nothing. The function is not granted to
  -- anon (056), so the call is refused before it runs; with EXECUTE it would
  -- return unauthenticated, checked through a JWT with no sub below.
  PERFORM pg_temp.check_eq('(4) anon calls record_lesson_open',
    pg_temp.as_anon(format(v_call, v_vo)), 'ERR:42501');
  PERFORM set_config('request.jwt.claims', json_build_object('role', 'authenticated')::text, true);
  PERFORM pg_temp.check_eq('(4) a caller with no auth.uid()',
    (SELECT public.record_lesson_open(v_vo)::text), '{"ok": false, "error": "unauthenticated"}');
  PERFORM set_config('request.jwt.claims', '', true);
  PERFORM pg_temp.check_eq('(4) ...positive control: u on the same version',
    pg_temp.as_user(u, format(v_call, v_vo)), '{"ok": true}');

  -- (5) Unreadable: a paid lesson u has not bought, and a version that does
  -- not exist. Neither writes a row.
  PERFORM pg_temp.check_eq('(5) u opens the paid lesson',
    pg_temp.as_user(u, format(v_call, v_vp)), '{"ok": false, "error": "not_readable"}');
  PERFORM pg_temp.check_eq('(5) u opens a version that does not exist',
    pg_temp.as_user(u, format(v_call, gen_random_uuid())), '{"ok": false, "error": "not_readable"}');
  PERFORM pg_temp.check_eq('(5) ...no row for the paid lesson',
    (SELECT count(*)::text FROM lesson_opens WHERE user_id = u AND lesson_id = v_paid), '0');
  INSERT INTO course_entitlements (user_id, course_id, source) VALUES (u, v_c, 'grant');
  PERFORM pg_temp.check_eq('(5) ...positive control: with a grant, the paid lesson records',
    pg_temp.as_user(u, format(v_call, v_vp)), '{"ok": true}');
  PERFORM pg_temp.check_eq('(5) ...and its row exists',
    (SELECT count(*)::text FROM lesson_opens WHERE user_id = u AND lesson_id = v_paid), '1');

  RAISE NOTICE '121 PASS: record_lesson_open full protocol';
END;
$$;

ROLLBACK;
