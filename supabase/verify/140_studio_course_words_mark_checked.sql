-- ============================================================
-- supabase/verify/140_studio_course_words_mark_checked.sql — AUTH-031 follow-up (#423)
--
-- Full protocol for migration 140. NOT a migration: run after 140 is applied, as postgres. Seeds
-- its own data and ROLLS BACK. A failed assertion aborts with "PASS-140 FAIL: ...". Every denial
-- has a positive control beside it.
-- ============================================================
BEGIN;

CREATE TEMP TABLE tally (cells INTEGER NOT NULL);
INSERT INTO tally VALUES (0);

CREATE FUNCTION pg_temp.as_role(p_role TEXT, p_user UUID, p_sql TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE v TEXT;
BEGIN
  PERFORM set_config('request.jwt.claims', jsonb_strip_nulls(jsonb_build_object('sub', p_user, 'role', p_role))::text, true);
  PERFORM set_config('role', p_role, true);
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
  UPDATE pg_temp.tally SET cells = cells + 1;
  IF p_got IS DISTINCT FROM p_want THEN
    RAISE EXCEPTION 'PASS-140 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

-- mark_checked as p_user (NULL = anon): "ok:<marked>" or the error.
CREATE FUNCTION pg_temp.mark(p_user UUID, p_course UUID, p_ids UUID[])
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE t TEXT := pg_temp.as_role(CASE WHEN p_user IS NULL THEN 'anon' ELSE 'authenticated' END, p_user,
  format('SELECT public.studio_course_words_mark_checked(%L::uuid, %L::uuid[])::text', p_course, p_ids));
  r JSONB;
BEGIN
  IF t LIKE 'ERR:%' THEN RETURN t; END IF;
  r := t::jsonb;
  RETURN CASE WHEN r->>'ok' = 'true' THEN 'ok:' || (r->>'marked') ELSE r->>'error' END;
END;
$$;

-- The course's words, checked or not, as "phrase:C|phrase:u|..." by phrase_key.
CREATE FUNCTION pg_temp.state(p_course UUID)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT string_agg(phrase || ':' || CASE WHEN edited_at IS NULL THEN 'u' ELSE 'C' END, '|' ORDER BY phrase_key)
  FROM course_words WHERE course_id = p_course
$$;

DO $$
DECLARE
  ed  UUID := gen_random_uuid();  -- editor of crs, active seat
  lap UUID := gen_random_uuid();  -- editor of crs, lapsed seat
  oth UUID := gen_random_uuid();  -- active seat, editor of crs2 only
  lrn UUID := gen_random_uuid();  -- a learner
  crs UUID; crs2 UUID;
  a UUID; b UUID; c UUID; nt UUID; del UUID; done UUID; foreign_id UUID;
  stamp TIMESTAMPTZ := '2026-01-01 00:00:00+00';
  many UUID[];
BEGIN
  INSERT INTO auth.users (id, aud, role, email)
  SELECT u, 'authenticated', 'authenticated', 'v140-' || u || '@verify.test'
  FROM unnest(ARRAY[ed, lap, oth, lrn]) u;
  INSERT INTO courses (slug, title, level, status) VALUES ('v140-a', 'Course A', 'A2', 'draft') RETURNING id INTO crs;
  INSERT INTO courses (slug, title, level, status) VALUES ('v140-b', 'Course B', 'B1', 'draft') RETURNING id INTO crs2;
  INSERT INTO course_editors (course_id, user_id, granted_by) VALUES (crs, ed, ed), (crs, lap, ed), (crs2, oth, oth);
  INSERT INTO author_seats (user_id, kind, public_name, expires_at, granted_by) VALUES
    (ed, 'teacher', 'Ed', NULL, ed), (lap, 'teacher', 'Lap', now() - interval '1 day', ed), (oth, 'teacher', 'Oth', NULL, oth);

  INSERT INTO course_words (course_id, phrase, translation) VALUES (crs, 'alpha', 'альфа') RETURNING id INTO a;
  INSERT INTO course_words (course_id, phrase, translation) VALUES (crs, 'beta', 'бета') RETURNING id INTO b;
  INSERT INTO course_words (course_id, phrase, translation) VALUES (crs, 'gamma', 'гамма') RETURNING id INTO c;
  INSERT INTO course_words (course_id, phrase, translation) VALUES (crs, 'no translation', NULL) RETURNING id INTO nt;
  INSERT INTO course_words (course_id, phrase, translation, deleted_at, edited_at) VALUES (crs, 'deleted', 'x', now(), NULL) RETURNING id INTO del;
  INSERT INTO course_words (course_id, phrase, translation, edited_at) VALUES (crs, 'done', 'готово', stamp) RETURNING id INTO done;
  INSERT INTO course_words (course_id, phrase, translation) VALUES (crs2, 'foreign', 'чужое') RETURNING id INTO foreign_id;

  PERFORM pg_temp.check_eq('seed: users/courses/seats/words',
    (SELECT count(*) FROM auth.users WHERE email LIKE 'v140-%@verify.test')::text || '/' ||
    (SELECT count(*) FROM courses WHERE slug LIKE 'v140-%')::text || '/' ||
    (SELECT count(*) FROM author_seats WHERE user_id IN (ed, lap, oth))::text || '/' ||
    (SELECT count(*) FROM course_words WHERE course_id IN (crs, crs2))::text, '4/2/3/7');
  PERFORM pg_temp.check_eq('seed: seats active? ed/lap/oth',
    _studio_can_write(ed)::text || '/' || _studio_can_write(lap)::text || '/' || _studio_can_write(oth)::text, 'true/false/true');

  PERFORM pg_temp.check_eq('anon: denied (no grant)', pg_temp.mark(NULL, crs, ARRAY[a]), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner: forbidden', pg_temp.mark(lrn, crs, ARRAY[a]), 'forbidden');
  PERFORM pg_temp.check_eq('other course''s editor (active seat): forbidden', pg_temp.mark(oth, crs, ARRAY[a]), 'forbidden');
  PERFORM pg_temp.check_eq('lapsed seat: forbidden', pg_temp.mark(lap, crs, ARRAY[a]), 'forbidden');
  PERFORM pg_temp.check_eq('...nothing marked', pg_temp.state(crs),
    'alpha:u|beta:u|deleted:u|done:C|gamma:u|no translation:u');

  PERFORM pg_temp.check_eq('active seat: marks alpha and beta [control]', pg_temp.mark(ed, crs, ARRAY[a, b]), 'ok:2');
  PERFORM pg_temp.check_eq('...only those two', pg_temp.state(crs),
    'alpha:C|beta:C|deleted:u|done:C|gamma:u|no translation:u');

  PERFORM pg_temp.check_eq('skips: no translation, deleted, already checked, another course''s word, unknown id',
    pg_temp.mark(ed, crs, ARRAY[nt, del, done, foreign_id, gen_random_uuid()]), 'ok:0');
  PERFORM pg_temp.check_eq('...none of them changed', pg_temp.state(crs) || ' / ' || pg_temp.state(crs2),
    'alpha:C|beta:C|deleted:u|done:C|gamma:u|no translation:u / foreign:u');
  PERFORM pg_temp.check_eq('an already checked word keeps its edited_at',
    (SELECT edited_at = stamp FROM course_words WHERE id = done)::text, 'true');
  PERFORM pg_temp.check_eq('marking again is a no-op', pg_temp.mark(ed, crs, ARRAY[a, b]), 'ok:0');
  PERFORM pg_temp.check_eq('mixed list: only gamma', pg_temp.mark(ed, crs, ARRAY[a, c, nt]), 'ok:1');
  PERFORM pg_temp.check_eq('the other course''s editor on its own word [control]', pg_temp.mark(oth, crs2, ARRAY[foreign_id]), 'ok:1');

  PERFORM pg_temp.check_eq('empty list', pg_temp.mark(ed, crs, ARRAY[]::uuid[]), 'empty');
  SELECT array_agg(gen_random_uuid()) INTO many FROM generate_series(1, 101);
  PERFORM pg_temp.check_eq('101 ids', pg_temp.mark(ed, crs, many), 'too_many_rows');
  PERFORM pg_temp.check_eq('100 ids accepted [control]', pg_temp.mark(ed, crs, many[1:100]), 'ok:0');

  RAISE NOTICE 'PASS-140 PASS: 140 full protocol, % cells', (SELECT cells FROM pg_temp.tally);
END;
$$;

ROLLBACK;
