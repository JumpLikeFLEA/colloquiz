-- ============================================================
-- supabase/verify/115_notebook_skip_off_task.sql
--
-- Full protocol for migration 115 (docs/decisions/0262 Decision 1; needs everything through
-- 115). NOT a migration: run after 115 is applied, as postgres. Seeds its own data and ROLLS
-- BACK. A failed assertion aborts with "0262 FAIL: ...". The off-task denial has its positive
-- control beside it: the same result without taskFit, and with taskFit "on_task", still copies.
-- Adapted for 141 (VOC-012): a copy writes a fix and a summary, no said row (1/1, was 2/1).
-- ============================================================
BEGIN;

CREATE FUNCTION pg_temp.as_role(p_role TEXT, p_user UUID, p_sql TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE v TEXT;
BEGIN
  PERFORM set_config('request.jwt.claims', json_strip_nulls(json_build_object('sub', p_user, 'role', p_role))::text, true);
  PERFORM set_config('role', p_role, true);
  EXECUTE p_sql INTO v;
  PERFORM set_config('role', 'postgres', true);
  RETURN v;
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('role', 'postgres', true);
  RETURN 'ERR:' || SQLSTATE;
END;
$$;

CREATE FUNCTION pg_temp.as_user(p_user UUID, p_sql TEXT)
RETURNS TEXT LANGUAGE sql AS $$ SELECT pg_temp.as_role('authenticated', p_user, p_sql) $$;

CREATE TEMP TABLE pg_temp.tally (n INTEGER NOT NULL);
INSERT INTO pg_temp.tally VALUES (0);

CREATE FUNCTION pg_temp.check_eq(p_label TEXT, p_got TEXT, p_want TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  UPDATE pg_temp.tally SET n = n + 1;
  RAISE NOTICE '% -> got % (want %)', p_label, p_got, p_want;
  IF p_got IS DISTINCT FROM p_want THEN
    RAISE EXCEPTION '0262 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

CREATE FUNCTION pg_temp.send(p_user UUID, p_lesson UUID, p_sub UUID)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
  v_name TEXT := (SELECT course_id FROM lessons WHERE id = p_lesson)::text || '/' || p_user::text || '/' || p_sub::text || '.webm';
BEGIN
  INSERT INTO storage.objects (bucket_id, name, owner_id, metadata)
  VALUES ('voice-recordings', v_name, p_user::text, '{"mimetype":"audio/webm","size":1234}'::jsonb);
  RETURN pg_temp.as_user(p_user, format(
    $q$ SELECT CASE WHEN r->>'ok' = 'true' THEN 'ok:' || (r->>'analysed') ELSE r->>'error' END
        FROM (SELECT public.submit_voice_recording(%L, %L, 'vt1', %L) AS r) x $q$, p_sub, p_lesson, v_name));
END;
$$;

CREATE FUNCTION pg_temp.finish(p_sub UUID, p_result JSONB, p_kind TEXT, p_base UUID DEFAULT NULL)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT pg_temp.as_role('service_role', NULL, format(
    $q$ SELECT public.voice_analysis_finish(%L, 'I was about to leave and I have went home', %L::jsonb, %L, 'v0', 'm', '{}'::jsonb, %L)::text $q$,
    p_sub, p_result, p_kind, p_base));
$$;

-- entries/summaries of one take
CREATE FUNCTION pg_temp.cnt(p_sub UUID)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT (SELECT count(*) FROM notebook_entries WHERE submission_id = p_sub)::text || '/' ||
         (SELECT count(*) FROM notebook_summaries WHERE submission_id = p_sub)::text
$$;

-- 112's stored result, with a taskFit when given.
CREATE FUNCTION pg_temp.res(p_fit TEXT)
RETURNS JSONB LANGUAGE sql AS $$
  SELECT jsonb_build_object(
    'v', 1, 'kind', 'first', 'summary', 'Sum', 'howItSounds', 'ok', 'goal', 'A goal',
    'expressionsUsed', '[{"expression":"be about to","quote":"was about to","exact":false,"span":{"start":2,"end":14}}]'::jsonb,
    'errors', '[{"quote":"I have went","correction":"I went","category":"grammar","explanation":"Past.","span":{"start":25,"end":36}}]'::jsonb,
    'mainError', 0)
  || CASE WHEN p_fit IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('taskFit', p_fit) END
$$;

DO $$
DECLARE
  a UUID := gen_random_uuid();
  cs UUID; l1 UUID; l2 UUID; l3 UUID; l4 UUID;
  s_off UUID := gen_random_uuid(); s_none UUID := gen_random_uuid();
  s_on UUID := gen_random_uuid(); s_part UUID := gen_random_uuid();
  doc JSONB := '[{"id":"vt1","kind":"task","type":"voice","prompt":{"paragraphs":[{"runs":[{"text":"Say it"}]}]},"maxSeconds":60}]';
BEGIN
  INSERT INTO auth.users (id, aud, role, email) VALUES (a, 'authenticated', 'authenticated', 'v115-' || a || '@verify.test');
  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url) VALUES
    ('v115-cs', 'CS', 'A2', 'published', 'self_paced', 's', 'c') RETURNING id INTO cs;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (cs, 1, 'L1', 'l1', 'anyone') RETURNING id INTO l1;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (cs, 2, 'L2', 'l2', 'anyone') RETURNING id INTO l2;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (cs, 3, 'L3', 'l3', 'anyone') RETURNING id INTO l3;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (cs, 4, 'L4', 'l4', 'anyone') RETURNING id INTO l4;
  INSERT INTO lesson_versions (lesson_id, document, source) SELECT x, doc, 'editor' FROM unnest(ARRAY[l1,l2,l3,l4]) x;
  UPDATE lessons l SET published_version_id = v.id FROM lesson_versions v WHERE v.lesson_id = l.id AND l.course_id = cs;

  PERFORM pg_temp.check_eq('seed: 4 sends', pg_temp.send(a, l1, s_off) || pg_temp.send(a, l2, s_none)
    || pg_temp.send(a, l3, s_on) || pg_temp.send(a, l4, s_part), 'ok:trueok:trueok:trueok:true');

  -- The denial: an off-task result finishes, copies nothing, and is stamped so nothing picks it again.
  PERFORM pg_temp.check_eq('off_task: finishes', pg_temp.finish(s_off, pg_temp.res('off_task'), 'first'), 'true');
  PERFORM pg_temp.check_eq('off_task: entries/summaries', pg_temp.cnt(s_off), '0/0');
  PERFORM pg_temp.check_eq('off_task: stamped copied',
    (SELECT (notebook_copied_at IS NOT NULL)::text FROM voice_analyses WHERE submission_id = s_off), 'true');
  PERFORM pg_temp.check_eq('off_task: the copy run again answers false and copies nothing',
    _notebook_copy(s_off)::text || ' ' || pg_temp.cnt(s_off), 'false 0/0');
  UPDATE voice_analyses SET notebook_copied_at = NULL WHERE submission_id = s_off;
  PERFORM pg_temp.check_eq('off_task, unstamped by hand: the copy still copies nothing',
    _notebook_copy(s_off)::text || ' ' || pg_temp.cnt(s_off), 'false 0/0');
  -- A statement of its own: the stamp the copy wrote is not visible inside the statement that ran it.
  PERFORM pg_temp.check_eq('off_task, unstamped by hand: and stamps it again',
    (SELECT (notebook_copied_at IS NOT NULL)::text FROM voice_analyses WHERE submission_id = s_off), 'true');

  -- Positive controls: the same result with no taskFit (every row before first-v3), on_task and
  -- partly each copy their fix row and summary (no said row since 141).
  PERFORM pg_temp.check_eq('no taskFit / on_task / partly: finish',
    pg_temp.finish(s_none, pg_temp.res(NULL), 'first') || pg_temp.finish(s_on, pg_temp.res('on_task'), 'first')
    || pg_temp.finish(s_part, pg_temp.res('partly'), 'first'), 'truetruetrue');
  PERFORM pg_temp.check_eq('no taskFit / on_task / partly: entries/summaries',
    pg_temp.cnt(s_none) || ' ' || pg_temp.cnt(s_on) || ' ' || pg_temp.cnt(s_part), '1/1 1/1 1/1');
  PERFORM pg_temp.check_eq('the learner reads 3 entries and 3 summaries, none from the off-task take',
    pg_temp.as_user(a, $q$ SELECT jsonb_array_length(public.my_notebook()->'entries') || '/' || jsonb_array_length(public.my_notebook()->'summaries') $q$),
    '3/3');
  PERFORM pg_temp.check_eq('_notebook_copy_missing finds nothing left to copy', _notebook_copy_missing()::text, '0');
  PERFORM pg_temp.check_eq('_notebook_copy: still no client role',
    has_function_privilege('authenticated', 'public._notebook_copy(uuid)', 'EXECUTE')::text || '/' ||
    has_function_privilege('anon', 'public._notebook_copy(uuid)', 'EXECUTE')::text, 'false/false');

  RAISE NOTICE '0262 PASS: 115 full protocol (% asserted cells)', (SELECT t.n FROM pg_temp.tally t);
END;
$$;

ROLLBACK;
