-- ============================================================
-- supabase/verify/118_course_phrases_from_import.sql
--
-- Full protocol for migration 118. NOT a migration: run after 118 is applied,
-- as postgres. Seeds its own data and ROLLS BACK. A failed assertion aborts
-- with "118 FAIL: ...". Every refusal is paired with a positive control: the
-- same course written by service_role with a valid list.
-- ============================================================
BEGIN;

CREATE FUNCTION pg_temp.as_role(p_role TEXT, p_user UUID, p_sql TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE v TEXT;
BEGIN
  PERFORM set_config('request.jwt.claims',
    CASE WHEN p_user IS NULL THEN json_build_object('role', p_role)
         ELSE json_build_object('sub', p_user, 'role', p_role) END::text, true);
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
  IF p_got IS DISTINCT FROM p_want THEN
    RAISE EXCEPTION '118 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

-- A course's phrases as "1=text[chip]|2=..." ('' for none), read as postgres.
CREATE FUNCTION pg_temp.rows(p_course UUID)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT COALESCE(string_agg(position || '=' || text_en || '[' || COALESCE(chip_label, '') || ']', '|' ORDER BY position), '')
    FROM course_phrases WHERE course_id = p_course;
$$;

-- replace_course_phrases as service_role; returns ok/error[:position].
CREATE FUNCTION pg_temp.put(p_course UUID, p_json TEXT)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT pg_temp.as_role('service_role', NULL, format(
    'SELECT (SELECT CASE WHEN (r->>''ok'')::boolean THEN ''ok'' ELSE (r->>''error'') || COALESCE('':'' || (r->>''position''), '''') END
               FROM (SELECT public.replace_course_phrases(%L, %L::jsonb) AS r) s)', p_course, p_json));
$$;

DO $$
DECLARE
  c        UUID := gen_random_uuid();
  u        UUID := gen_random_uuid();
  five     TEXT := '[{"text":" No way! ","chip":"No way!"},{"text":"You bought a food truck?","chip":"A food truck?"},'
                   '{"text":"I can''t believe it.","chip":"Can''t believe it"},{"text":"Tell me everything.","chip":"Tell me everything"},'
                   '{"text":"That''s amazing!","chip":"Amazing!"}]';
  four     TEXT := '[{"text":"One","chip":"1"},{"text":"Two","chip":"2"},{"text":"Three","chip":"3"},{"text":"Four","chip":"4"}]';
BEGIN
  INSERT INTO courses (id, slug, title, level, status) VALUES (c, 'verify-118-' || substr(c::text, 1, 8), 'Verify 118', 'A2', 'draft');

  -- The manual path is gone.
  PERFORM pg_temp.check_eq('set_course_phrases is dropped',
    (to_regprocedure('public.set_course_phrases(uuid, jsonb)') IS NULL)::text, 'true');

  -- Positive controls: 5 and 4 phrases, trimmed, in order, chips kept.
  PERFORM pg_temp.check_eq('service_role writes 5', pg_temp.put(c, five), 'ok');
  PERFORM pg_temp.check_eq('5 rows stored, trimmed',
    pg_temp.rows(c),
    '1=No way![No way!]|2=You bought a food truck?[A food truck?]|3=I can''t believe it.[Can''t believe it]|4=Tell me everything.[Tell me everything]|5=That''s amazing![Amazing!]');
  PERFORM pg_temp.check_eq('service_role replaces with 4', pg_temp.put(c, four), 'ok');
  PERFORM pg_temp.check_eq('4 rows replace the 5', pg_temp.rows(c), '1=One[1]|2=Two[2]|3=Three[3]|4=Four[4]');

  -- Refusals; each leaves the 4 rows as they were.
  PERFORM pg_temp.check_eq('3 items refused',
    pg_temp.put(c, '[{"text":"a","chip":"a"},{"text":"b","chip":"b"},{"text":"c","chip":"c"}]'), 'too_few');
  PERFORM pg_temp.check_eq('6 items refused',
    pg_temp.put(c, '[{"text":"a","chip":"a"},{"text":"b","chip":"b"},{"text":"c","chip":"c"},{"text":"d","chip":"d"},{"text":"e","chip":"e"},{"text":"f","chip":"f"}]'), 'too_many');
  PERFORM pg_temp.check_eq('duplicate (case aside) refused',
    pg_temp.put(c, '[{"text":"Hi","chip":"a"},{"text":"b","chip":"b"},{"text":"hi","chip":"c"},{"text":"d","chip":"d"}]'), 'duplicate:3');
  PERFORM pg_temp.check_eq('81-character phrase refused',
    pg_temp.put(c, format('[{"text":"%s","chip":"a"},{"text":"b","chip":"b"},{"text":"c","chip":"c"},{"text":"d","chip":"d"}]', repeat('x', 81))), 'too_long:1');
  PERFORM pg_temp.check_eq('80-character phrase accepted (boundary control)',
    pg_temp.put(c, format('[{"text":"%s","chip":"a"},{"text":"b","chip":"b"},{"text":"c","chip":"c"},{"text":"d","chip":"d"}]', repeat('x', 80))), 'ok');
  PERFORM pg_temp.check_eq('25-character chip refused',
    pg_temp.put(c, format('[{"text":"a","chip":"%s"},{"text":"b","chip":"b"},{"text":"c","chip":"c"},{"text":"d","chip":"d"}]', repeat('y', 25))), 'chip_too_long:1');
  PERFORM pg_temp.check_eq('missing chip refused',
    pg_temp.put(c, '[{"text":"a"},{"text":"b","chip":"b"},{"text":"c","chip":"c"},{"text":"d","chip":"d"}]'), 'invalid_shape:1');
  PERFORM pg_temp.check_eq('line break refused',
    pg_temp.put(c, '[{"text":"a\nb","chip":"a"},{"text":"b","chip":"b"},{"text":"c","chip":"c"},{"text":"d","chip":"d"}]'), 'too_long:1');
  PERFORM pg_temp.check_eq('unknown course refused',
    pg_temp.put(gen_random_uuid(), four), 'course_not_found');
  PERFORM pg_temp.check_eq('refusals left the last good list',
    (SELECT count(*)::text FROM course_phrases WHERE course_id = c), '4');

  -- No user session may write.
  PERFORM pg_temp.check_eq('authenticated: EXECUTE denied',
    pg_temp.as_role('authenticated', u, format('SELECT public.replace_course_phrases(%L, %L::jsonb)::text', c, four)), 'ERR:42501');
  PERFORM pg_temp.check_eq('anon: EXECUTE denied',
    pg_temp.as_role('anon', NULL, format('SELECT public.replace_course_phrases(%L, %L::jsonb)::text', c, four)), 'ERR:42501');
  PERFORM pg_temp.check_eq('authenticated: INSERT on the table denied',
    pg_temp.as_role('authenticated', u, format('INSERT INTO public.course_phrases (course_id, position, text_en) VALUES (%L, 5, ''x'') RETURNING 1', c)), 'ERR:42501');

  -- The read path (117's policy, unchanged): a visitor reads a published course's phrases,
  -- never a draft's.
  PERFORM pg_temp.check_eq('anon: draft course phrases hidden',
    pg_temp.as_role('anon', NULL, format('SELECT count(*)::text FROM public.course_phrases WHERE course_id = %L', c)), '0');
  UPDATE courses SET status = 'published', subtitle = 'Verify', cover_image_url = 'https://example.test/c.png' WHERE id = c;
  PERFORM pg_temp.check_eq('anon: published course phrases readable (control)',
    pg_temp.as_role('anon', NULL, format('SELECT count(*)::text FROM public.course_phrases WHERE course_id = %L', c)), '4');

  RAISE NOTICE '118 PASS';
END;
$$;

ROLLBACK;
