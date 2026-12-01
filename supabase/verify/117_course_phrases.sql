-- ============================================================
-- supabase/verify/117_course_phrases.sql
--
-- Full protocol for migration 117 (needs 082 and 083 applied). NOT a
-- migration: run after 117 is applied, as postgres. Seeds its own data and
-- ROLLS BACK. A failed assertion aborts with "117 FAIL: ...". Every denial is
-- paired with a positive control: the same call or read succeeding for the
-- caller who should be able to make it.
-- ============================================================
BEGIN;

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
    RAISE EXCEPTION '117 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

-- A course's phrases as "1=text[label]|2=..." ('' for none), read as postgres.
CREATE FUNCTION pg_temp.rows(p_course UUID)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT COALESCE(string_agg(position || '=' || text_en || COALESCE('[' || chip_label || ']', ''), '|' ORDER BY position), '')
    FROM course_phrases WHERE course_id = p_course;
$$;

-- set_course_phrases as the user; returns ok/error (and position when given).
CREATE FUNCTION pg_temp.set(p_user UUID, p_course UUID, p_json TEXT)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT pg_temp.as_user(p_user, format(
    'SELECT (SELECT CASE WHEN (r->>''ok'')::boolean THEN ''ok:'' || (r->>''count'') ELSE (r->>''error'') || COALESCE('':'' || (r->>''position''), '''') END FROM (SELECT public.set_course_phrases(%L, %L::jsonb) AS r) s)',
    p_course, p_json));
$$;

DO $$
DECLARE
  a   UUID := gen_random_uuid();  -- admin, no seat
  p   UUID := gen_random_uuid();  -- plain user, no seat, edits nothing
  t   UUID := gen_random_uuid();  -- active seat; edits c_pub, c_draft
  tl  UUID := gen_random_uuid();  -- LAPSED seat; edits c_lapsed
  c_pub    UUID := gen_random_uuid();  -- published
  c_draft  UUID := gen_random_uuid();  -- draft
  c_other  UUID := gen_random_uuid();  -- published, no seeded editor
  c_lapsed UUID := gen_random_uuid();  -- draft, edited by tl
  v_three CONSTANT TEXT := '[{"text":"  No way! You bought a food truck?  ","label":" Surprise "},{"text":"I''m on my way.","label":null},{"text":"Could you say that again?"}]';
  v_three_rows CONSTANT TEXT := '1=No way! You bought a food truck?[Surprise]|2=I''m on my way.|3=Could you say that again?';
BEGIN
  INSERT INTO auth.users (id, aud, role, email) VALUES
    (a,  'authenticated', 'authenticated', 'a-'  || a  || '@verify.test'),
    (p,  'authenticated', 'authenticated', 'p-'  || p  || '@verify.test'),
    (t,  'authenticated', 'authenticated', 't-'  || t  || '@verify.test'),
    (tl, 'authenticated', 'authenticated', 'tl-' || tl || '@verify.test');
  UPDATE profiles SET role = 'admin' WHERE id = a;

  INSERT INTO author_seats (user_id, kind, public_name, expires_at, granted_by) VALUES
    (t,  'teacher', 'Seat T',  NULL,                      a),
    (tl, 'teacher', 'Seat TL', now() - interval '3 days', a);

  INSERT INTO courses (id, slug, title, subtitle, status, level, cover_image_url) VALUES
    (c_pub,    'verify-117-pub-'    || left(c_pub::text, 8),    'V pub',    'S',  'published', 'A2', 'https://example.test/c.png'),
    (c_draft,  'verify-117-draft-'  || left(c_draft::text, 8),  'V draft',  NULL, 'draft',     'B1', NULL),
    (c_other,  'verify-117-other-'  || left(c_other::text, 8),  'V other',  'S',  'published', 'B2', 'https://example.test/c.png'),
    (c_lapsed, 'verify-117-lapsed-' || left(c_lapsed::text, 8), 'V lapsed', NULL, 'draft',     'A2', NULL);
  INSERT INTO course_editors (course_id, user_id, granted_by) VALUES
    (c_pub, t, a), (c_draft, t, a), (c_lapsed, tl, a);

  -- 1. Privileges -------------------------------------------------------------
  PERFORM pg_temp.check_eq('no INSERT, UPDATE, DELETE or TRUNCATE for anon or authenticated',
    (SELECT count(*)::text FROM (VALUES ('anon'), ('authenticated')) r(role)
       CROSS JOIN (VALUES ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE')) pr(priv)
      WHERE has_table_privilege(r.role, 'public.course_phrases', pr.priv)), '0');
  PERFORM pg_temp.check_eq('...SELECT for both roles (positive control)',
    (SELECT count(*)::text FROM (VALUES ('anon'), ('authenticated')) r(role)
      WHERE has_table_privilege(r.role, 'public.course_phrases', 'SELECT')), '2');
  PERFORM pg_temp.check_eq('an editor cannot INSERT directly (42501)',
    pg_temp.as_user(t, format('WITH i AS (INSERT INTO public.course_phrases (course_id, position, text_en) VALUES (%L, 1, ''x'') RETURNING 1) SELECT count(*)::text FROM i', c_pub)), 'ERR:42501');
  PERFORM pg_temp.check_eq('anon cannot execute set_course_phrases',
    has_function_privilege('anon', 'public.set_course_phrases(uuid, jsonb)', 'EXECUTE')::text, 'false');
  PERFORM pg_temp.check_eq('authenticated can (positive control: the gate is inside)',
    has_function_privilege('authenticated', 'public.set_course_phrases(uuid, jsonb)', 'EXECUTE')::text, 'true');

  -- 2. Who may write ----------------------------------------------------------
  PERFORM pg_temp.check_eq('a plain user is refused on c_pub', pg_temp.set(p, c_pub, v_three), 'forbidden');
  PERFORM pg_temp.check_eq('...nothing written', pg_temp.rows(c_pub), '');
  PERFORM pg_temp.check_eq('the seated editor writes 3 phrases on c_pub (positive control)', pg_temp.set(t, c_pub, v_three), 'ok:3');
  PERFORM pg_temp.check_eq('...stored trimmed, in order, a blank label as NULL', pg_temp.rows(c_pub), v_three_rows);
  PERFORM pg_temp.check_eq('the editor is refused on a course they do not edit', pg_temp.set(t, c_other, v_three), 'forbidden');
  PERFORM pg_temp.check_eq('...the admin writes there (positive control)', pg_temp.set(a, c_other, '[{"text":"Hello there"}]'), 'ok:1');
  PERFORM pg_temp.check_eq('a lapsed seat is refused on its own course', pg_temp.set(tl, c_lapsed, v_three), 'forbidden');
  PERFORM pg_temp.check_eq('...nothing written', pg_temp.rows(c_lapsed), '');
  PERFORM pg_temp.check_eq('...the admin writes there (positive control)', pg_temp.set(a, c_lapsed, '[{"text":"Hi"}]'), 'ok:1');
  PERFORM pg_temp.check_eq('anon is refused (42501)',
    pg_temp.as_anon(format('SELECT (public.set_course_phrases(%L, ''[]''::jsonb))->>''ok''', c_pub)), 'ERR:42501');

  -- 3. Shape refusals (each leaves c_pub's 3 phrases as they were) -------------
  PERFORM pg_temp.check_eq('6 phrases: too_many', pg_temp.set(t, c_pub,
    '[{"text":"a"},{"text":"b"},{"text":"c"},{"text":"d"},{"text":"e"},{"text":"f"}]'), 'too_many');
  PERFORM pg_temp.check_eq('81 characters: too_long', pg_temp.set(t, c_pub,
    format('[{"text":"ok"},{"text":"%s"}]', repeat('x', 81))), 'too_long:2');
  PERFORM pg_temp.check_eq('...80 characters is allowed (positive control, on c_draft)', pg_temp.set(t, c_draft,
    format('[{"text":"%s"}]', repeat('x', 80))), 'ok:1');
  PERFORM pg_temp.check_eq('a line break: too_long', pg_temp.set(t, c_pub, '[{"text":"one\ntwo"}]'), 'too_long:1');
  PERFORM pg_temp.check_eq('blank text: empty', pg_temp.set(t, c_pub, '[{"text":"   "}]'), 'empty:1');
  PERFORM pg_temp.check_eq('a 25-character label: label_too_long', pg_temp.set(t, c_pub,
    format('[{"text":"ok","label":"%s"}]', repeat('y', 25))), 'label_too_long:1');
  PERFORM pg_temp.check_eq('the same phrase twice, case aside: duplicate', pg_temp.set(t, c_pub,
    '[{"text":"Hello"},{"text":" hello "}]'), 'duplicate:2');
  PERFORM pg_temp.check_eq('not an array: invalid_shape', pg_temp.set(t, c_pub, '{"text":"x"}'), 'invalid_shape');
  PERFORM pg_temp.check_eq('a number as text: invalid_shape', pg_temp.set(t, c_pub, '[{"text":5}]'), 'invalid_shape:1');
  PERFORM pg_temp.check_eq('...c_pub is unchanged after every refusal', pg_temp.rows(c_pub), v_three_rows);

  -- 4. Replace and clear --------------------------------------------------------
  PERFORM pg_temp.check_eq('replacing with 2 phrases', pg_temp.set(t, c_pub, '[{"text":"Second"},{"text":"First","label":"Hi"}]'), 'ok:2');
  PERFORM pg_temp.check_eq('...exactly those 2, renumbered', pg_temp.rows(c_pub), '1=Second|2=First[Hi]');
  PERFORM pg_temp.check_eq('an empty list clears', pg_temp.set(t, c_pub, '[]'), 'ok:0');
  PERFORM pg_temp.check_eq('...0 rows', pg_temp.rows(c_pub), '');
  PERFORM pg_temp.check_eq('set back to 3', pg_temp.set(t, c_pub, v_three), 'ok:3');

  -- 5. Reads --------------------------------------------------------------------
  PERFORM pg_temp.check_eq('anon reads the published course''s 3 phrases',
    pg_temp.as_anon(format('SELECT count(*)::text FROM public.course_phrases WHERE course_id = %L', c_pub)), '3');
  PERFORM pg_temp.check_eq('c_draft has 1 phrase (as postgres)', (SELECT count(*)::text FROM course_phrases WHERE course_id = c_draft), '1');
  PERFORM pg_temp.check_eq('...anon reads none of a draft''s',
    pg_temp.as_anon(format('SELECT count(*)::text FROM public.course_phrases WHERE course_id = %L', c_draft)), '0');
  PERFORM pg_temp.check_eq('...a plain user reads none of it',
    pg_temp.as_user(p, format('SELECT count(*)::text FROM public.course_phrases WHERE course_id = %L', c_draft)), '0');
  PERFORM pg_temp.check_eq('...its editor reads it (positive control)',
    pg_temp.as_user(t, format('SELECT count(*)::text FROM public.course_phrases WHERE course_id = %L', c_draft)), '1');

  -- 6. Table checks, as postgres --------------------------------------------------
  BEGIN
    INSERT INTO course_phrases (course_id, position, text_en) VALUES (c_other, 2, ' padded ');
    RAISE EXCEPTION '117 FAIL: an untrimmed phrase was accepted by the table';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'an untrimmed phrase -> check_violation (want check_violation)';
  END;
  BEGIN
    INSERT INTO course_phrases (course_id, position, text_en) VALUES (c_other, 6, 'six');
    RAISE EXCEPTION '117 FAIL: position 6 was accepted by the table';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'position 6 -> check_violation (want check_violation)';
  END;

  -- 7. Deleting a course removes its phrases --------------------------------------
  PERFORM pg_temp.check_eq('before: c_other has 1 phrase', pg_temp.rows(c_other), '1=Hello there');
  DELETE FROM courses WHERE id = c_other;
  PERFORM pg_temp.check_eq('after deleting the course: 0', (SELECT count(*)::text FROM course_phrases WHERE course_id = c_other), '0');
  PERFORM pg_temp.check_eq('...c_pub is untouched', (SELECT count(*)::text FROM course_phrases WHERE course_id = c_pub), '3');

  RAISE NOTICE '117 PASS: course_phrases full protocol';
END;
$$;

ROLLBACK;
