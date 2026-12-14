-- ============================================================
-- supabase/verify/130_writing_checks_editor_read.sql
--
-- Full protocol for migration 130 (docs/decisions/0314). NOT a migration: run
-- as postgres, after 130 is applied. Seeds its own data and ROLLS BACK. A
-- failed assertion aborts with "PASS-130 FAIL: ...". Every denial is paired
-- with a positive control proving the row is there and readable by the caller
-- who should read it.
-- ============================================================
BEGIN;

CREATE TEMP TABLE tally (cells INTEGER NOT NULL);
INSERT INTO tally VALUES (0);

-- Runs p_sql as the user (NULL = anon); its single text value, or 'ERR:<sqlstate>'.
CREATE FUNCTION pg_temp.run_as(p_user UUID, p_sql TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE v TEXT; r TEXT := CASE WHEN p_user IS NULL THEN 'anon' ELSE 'authenticated' END;
BEGIN
  PERFORM set_config('request.jwt.claims', jsonb_strip_nulls(jsonb_build_object('sub', p_user, 'role', r))::text, true);
  PERFORM set_config('role', r, true);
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
    RAISE EXCEPTION 'PASS-130 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

-- A published lesson with one writing task (w1). Returns {lesson, version}.
CREATE FUNCTION pg_temp.lesson(p_course UUID)
RETURNS UUID[] LANGUAGE plpgsql AS $$
DECLARE l UUID; v UUID;
BEGIN
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level)
  VALUES (p_course, 1, 'L1', 'l1', 'anyone') RETURNING id INTO l;
  INSERT INTO lesson_versions (lesson_id, document, source)
  VALUES (l, '[{"id":"w1","kind":"task","type":"writing","prompt":[{"text":"Write"}],"sendToTeacher":false}]'::jsonb, 'editor')
  RETURNING id INTO v;
  UPDATE lessons SET published_version_id = v WHERE id = l;
  RETURN ARRAY[l, v];
END;
$$;

-- How many of the given check ids the user can read.
CREATE FUNCTION pg_temp.sees(p_user UUID, p_ids UUID[])
RETURNS TEXT LANGUAGE sql AS $$
  SELECT pg_temp.run_as(p_user,
    format('SELECT count(*)::text FROM public.writing_checks WHERE id = ANY(%L::uuid[])', p_ids));
$$;

DO $$
DECLARE
  a   UUID := gen_random_uuid();  -- the learner who checked
  b   UUID := gen_random_uuid();  -- another learner
  ed  UUID := gen_random_uuid();  -- an editor of course 1
  ed2 UUID := gen_random_uuid();  -- an editor of course 2 only
  tl  UUID := gen_random_uuid();  -- a's linked teacher, who edits neither course
  adm UUID := gen_random_uuid();  -- an admin
  c1 UUID; c2 UUID; l1 UUID[]; l2 UUID[];
  cutoff TIMESTAMPTZ := _writing_checks_author_cutoff();
  k_done UUID; k_pend UUID; k_fail UUID; k_old UUID; k_c2 UUID;
BEGIN
  INSERT INTO auth.users (id, aud, role, email)
  SELECT u, 'authenticated', 'authenticated', tag || '-' || u || '@verify.test'
  FROM (VALUES (a,'a'),(b,'b'),(ed,'ed'),(ed2,'ed2'),(tl,'tl'),(adm,'adm')) x(u, tag);
  UPDATE profiles SET role = 'admin' WHERE id = adm;

  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url, listed)
  VALUES ('v130a', 'Writing 1', 'A2', 'published', 'self_paced', 's', 'c', true) RETURNING id INTO c1;
  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url, listed)
  VALUES ('v130b', 'Writing 2', 'B1', 'published', 'self_paced', 's', 'c', true) RETURNING id INTO c2;
  l1 := pg_temp.lesson(c1);
  l2 := pg_temp.lesson(c2);
  INSERT INTO course_editors (course_id, user_id, granted_by) VALUES (c1, ed, ed), (c2, ed2, ed2);
  INSERT INTO teacher_student_links (teacher_id, student_id, source) VALUES (tl, a, 'join_link');

  -- Rows written as postgres, the way the service-role pipeline writes them.
  -- k_old is a finished check made one day before the cutoff (0314 Decision 3).
  INSERT INTO writing_checks (user_id, course_id, lesson_id, block_id, lesson_version_id, body, status, result, created_at)
  VALUES (a, c1, l1[1], 'w1', l1[2], 'Done text',    'done',    '{"summary":"s"}', now()) RETURNING id INTO k_done;
  INSERT INTO writing_checks (user_id, course_id, lesson_id, block_id, lesson_version_id, body, status, created_at)
  VALUES (a, c1, l1[1], 'w2', l1[2], 'Pending text', 'pending', now()) RETURNING id INTO k_pend;
  INSERT INTO writing_checks (user_id, course_id, lesson_id, block_id, lesson_version_id, body, status, created_at)
  VALUES (a, c1, l1[1], 'w3', l1[2], 'Failed text',  'failed',  now()) RETURNING id INTO k_fail;
  INSERT INTO writing_checks (user_id, course_id, lesson_id, block_id, lesson_version_id, body, status, result, created_at)
  VALUES (a, c1, l1[1], 'w4', l1[2], 'Old text',     'done',    '{"summary":"s"}', cutoff - interval '1 day') RETURNING id INTO k_old;
  INSERT INTO writing_checks (user_id, course_id, lesson_id, block_id, lesson_version_id, body, status, result, created_at)
  VALUES (a, c2, l2[1], 'w1', l2[2], 'Course 2',     'done',    '{"summary":"s"}', now()) RETURNING id INTO k_c2;

  PERFORM pg_temp.check_eq('seed: 5 checks for a, 4 on course 1',
    (SELECT count(*) FROM writing_checks WHERE user_id = a)::text || '/' ||
    (SELECT count(*) FROM writing_checks WHERE user_id = a AND course_id = c1)::text, '5/4');

  -- ── 0. Objects ──────────────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('the cutoff is set and not in the future', (cutoff IS NOT NULL AND cutoff <= now())::text, 'true');
  PERFORM pg_temp.check_eq('policies on writing_checks: owner read + editor read, SELECT only',
    (SELECT string_agg(policyname || ':' || cmd, ',' ORDER BY policyname) FROM pg_policies
      WHERE schemaname = 'public' AND tablename = 'writing_checks'),
    'writing_checks: editor read:SELECT,writing_checks: owner read:SELECT');

  -- ── 1. The owner still reads every check (the positive control) ─────────
  PERFORM pg_temp.check_eq('a reads all five of their checks',
    pg_temp.sees(a, ARRAY[k_done, k_pend, k_fail, k_old, k_c2]), '5');

  -- ── 2. An editor of course 1 ────────────────────────────────────────────
  PERFORM pg_temp.check_eq('ed reads the finished check on their course',
    pg_temp.sees(ed, ARRAY[k_done]), '1');
  PERFORM pg_temp.check_eq('...with its body and result',
    pg_temp.run_as(ed, format('SELECT body || ''|'' || (result->>''summary'') FROM public.writing_checks WHERE id = %L', k_done)),
    'Done text|s');
  PERFORM pg_temp.check_eq('...but not a pending or a failed one', pg_temp.sees(ed, ARRAY[k_pend, k_fail]), '0');
  PERFORM pg_temp.check_eq('...nor one made before the cutoff', pg_temp.sees(ed, ARRAY[k_old]), '0');
  PERFORM pg_temp.check_eq('...nor one on a course they do not edit', pg_temp.sees(ed, ARRAY[k_c2]), '0');
  PERFORM pg_temp.check_eq('...and a plain SELECT returns only that one',
    pg_temp.run_as(ed, 'SELECT count(*)::text FROM public.writing_checks'), '1');

  -- ── 3. An editor of course 2: the course-2 check, nothing on course 1 ────
  PERFORM pg_temp.check_eq('ed2 reads the course-2 check', pg_temp.sees(ed2, ARRAY[k_c2]), '1');
  PERFORM pg_temp.check_eq('...and nothing on course 1', pg_temp.sees(ed2, ARRAY[k_done, k_pend, k_fail, k_old]), '0');

  -- ── 4. An admin: both finished checks after the cutoff, nothing else ────
  PERFORM pg_temp.check_eq('admin reads the two finished checks after the cutoff', pg_temp.sees(adm, ARRAY[k_done, k_c2]), '2');
  PERFORM pg_temp.check_eq('...not pending, failed or older ones', pg_temp.sees(adm, ARRAY[k_pend, k_fail, k_old]), '0');

  -- ── 5. Nobody else ──────────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('a linked teacher who edits neither course reads none',
    pg_temp.sees(tl, ARRAY[k_done, k_pend, k_fail, k_old, k_c2]), '0');
  PERFORM pg_temp.check_eq('another learner reads none', pg_temp.sees(b, ARRAY[k_done, k_pend, k_fail, k_old, k_c2]), '0');
  PERFORM pg_temp.check_eq('anon is refused', pg_temp.sees(NULL, ARRAY[k_done]), 'ERR:42501');

  -- ── 6. Columns and writes stay closed to an editor ──────────────────────
  PERFORM pg_temp.check_eq('ed reading usage is a grant error',
    pg_temp.run_as(ed, format('SELECT usage::text FROM public.writing_checks WHERE id = %L', k_done)), 'ERR:42501');
  PERFORM pg_temp.check_eq('...as is failure',
    pg_temp.run_as(ed, format('SELECT failure FROM public.writing_checks WHERE id = %L', k_done)), 'ERR:42501');
  PERFORM pg_temp.check_eq('ed cannot update a check',
    pg_temp.run_as(ed, format('UPDATE public.writing_checks SET body = ''x'' WHERE id = %L RETURNING body', k_done)), 'ERR:42501');
  PERFORM pg_temp.check_eq('ed cannot delete a check',
    pg_temp.run_as(ed, format('DELETE FROM public.writing_checks WHERE id = %L RETURNING id::text', k_done)), 'ERR:42501');
  PERFORM pg_temp.check_eq('...and the row is unchanged (the positive control)',
    (SELECT body FROM writing_checks WHERE id = k_done), 'Done text');

  RAISE NOTICE 'PASS-130 PASS: 130 full protocol, % cells', (SELECT cells FROM pg_temp.tally);
END;
$$;

ROLLBACK;
