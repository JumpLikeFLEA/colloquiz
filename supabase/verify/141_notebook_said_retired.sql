-- ============================================================
-- supabase/verify/141_notebook_said_retired.sql
--
-- Full protocol for migration 141 (VOC-012, docs/decisions/0331 rulings 2 and 3; needs
-- everything through 141). NOT a migration: run after 141 is applied, as postgres. Seeds its own
-- data and ROLLS BACK. A failed assertion aborts with "VOC-012 FAIL: ...". Every denial has its
-- positive control beside it:
--   - the copy writes no said row; the fix and the summary of the same take are written, and the
--     expression it skipped is one 123's copy would have kept (_notebook_item_ok and
--     _notebook_points both true for it);
--   - a linked teacher reads the fix and not a said row seeded on the same lesson, while the
--     learner reads both; an unlinked teacher with the same course and seat reads nothing;
--   - after the migration no said row is left outside this script's own seed.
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
    RAISE EXCEPTION 'VOC-012 FAIL: % (got %, want %)', p_label, p_got, p_want;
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

CREATE FUNCTION pg_temp.transcript()
RETURNS TEXT LANGUAGE sql AS $$ SELECT 'I was about to leave and I have went home'::text $$;

CREATE FUNCTION pg_temp.finish(p_sub UUID, p_result JSONB)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT pg_temp.as_role('service_role', NULL, format(
    $q$ SELECT public.voice_analysis_finish(%L, %L, %L::jsonb, 'first', 'v0', 'm', '{}'::jsonb, NULL)::text $q$,
    p_sub, pg_temp.transcript(), p_result));
$$;

-- 123's stored result: one expression used and one main error, both pointing at the transcript.
CREATE FUNCTION pg_temp.res()
RETURNS JSONB LANGUAGE sql AS $$
  SELECT jsonb_build_object(
    'v', 1, 'kind', 'first', 'summary', 'Sum', 'howItSounds', 'ok', 'goal', 'A goal',
    'expressionsUsed', '[{"expression":"be about to","quote":"was about to","exact":false,"span":{"start":2,"end":14}}]'::jsonb,
    'errors', '[{"quote":"I have went","correction":"I went","category":"grammar","explanation":"Past.","span":{"start":25,"end":36}}]'::jsonb,
    'mainError', 0)
$$;

-- kind:count of a JSON entries array, sorted; '-' when empty.
CREATE FUNCTION pg_temp.kinds(p_entries JSONB)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT COALESCE(string_agg(k || ':' || n, ',' ORDER BY k), '-')
  FROM (SELECT x->>'kind' k, count(*) n FROM jsonb_array_elements(p_entries) x GROUP BY 1) t
$$;

DO $$
DECLARE
  a UUID := gen_random_uuid(); tl UUID := gen_random_uuid(); tx UUID := gen_random_uuid();
  cs UUID; l1 UUID;
  s1 UUID := gen_random_uuid();
  doc JSONB := '[{"id":"vt1","kind":"task","type":"voice","prompt":{"paragraphs":[{"runs":[{"text":"Say it"}]}]},"maxSeconds":60}]';
  e JSONB;
BEGIN
  -- ── 0. The migration's state ────────────────────────────────────────────
  PERFORM pg_temp.check_eq('no said row is left anywhere before this script seeds one',
    (SELECT count(*)::text FROM notebook_entries WHERE kind = 'said'), '0');
  PERFORM pg_temp.check_eq('the kind CHECK still allows said (the table is unchanged; owner, 2026-12-20)',
    (SELECT (pg_get_constraintdef(oid) LIKE '%''said''%')::text FROM pg_constraint
      WHERE conrelid = 'public.notebook_entries'::regclass AND conname = 'notebook_entries_kind_check'), 'true');

  INSERT INTO auth.users (id, aud, role, email)
  SELECT x, 'authenticated', 'authenticated', 'v141-' || x || '@verify.test' FROM unnest(ARRAY[a, tl, tx]) x;
  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url) VALUES
    ('v141-cs', 'CS', 'A2', 'published', 'self_paced', 's', 'c') RETURNING id INTO cs;
  INSERT INTO course_editors (course_id, user_id, granted_by) VALUES (cs, tl, tl), (cs, tx, tx);
  INSERT INTO author_seats (user_id, kind, public_name, granted_by) VALUES (tl, 'teacher', 'Tl', tl), (tx, 'teacher', 'Tx', tx);
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (cs, 1, 'L1', 'l1', 'anyone') RETURNING id INTO l1;
  INSERT INTO lesson_versions (lesson_id, document, source) VALUES (l1, doc, 'editor');
  UPDATE lessons l SET published_version_id = v.id FROM lesson_versions v WHERE v.lesson_id = l.id AND l.course_id = cs;
  INSERT INTO teacher_student_links (teacher_id, student_id, source) VALUES (tl, a, 'join_link');

  -- ── 1. The copy ─────────────────────────────────────────────────────────
  e := pg_temp.res()->'expressionsUsed'->0;
  PERFORM pg_temp.check_eq('control: the expression is one 123''s copy would have kept (item ok / points at its words)',
    _notebook_item_ok(e)::text || '/' || _notebook_points(pg_temp.transcript(), e)::text, 'true/true');
  PERFORM pg_temp.check_eq('a sends a take and it finishes',
    pg_temp.send(a, l1, s1) || ' ' || pg_temp.finish(s1, pg_temp.res()), 'ok:true true');
  PERFORM pg_temp.check_eq('the take: fix / said / summary rows',
    (SELECT count(*) FILTER (WHERE kind = 'fix') || '/' || count(*) FILTER (WHERE kind = 'said')
       FROM notebook_entries WHERE submission_id = s1) || '/' ||
    (SELECT count(*) FROM notebook_summaries WHERE submission_id = s1), '1/0/1');
  PERFORM pg_temp.check_eq('the fix row is 123''s, explanation included [positive control]',
    (SELECT concat_ws('|', quote, correction, explanation) FROM notebook_entries WHERE submission_id = s1 AND kind = 'fix'),
    'I have went|I went|Past.');
  PERFORM pg_temp.check_eq('the analysis is stamped copied, so no sweep picks it again',
    (SELECT (notebook_copied_at IS NOT NULL)::text FROM voice_analyses WHERE submission_id = s1) || '/' ||
    _notebook_copy(s1)::text, 'true/false');

  -- ── 2. The linked teacher ───────────────────────────────────────────────
  -- A said row as 112's copy wrote one, on the same lesson and take, seeded so the denial is not
  -- over an empty set.
  INSERT INTO notebook_entries (user_id, kind, submission_id, course_id, lesson_id, course_title, lesson_title, phrase, quote, exact)
  VALUES (a, 'said', s1, cs, l1, 'CS', 'L1', 'be about to', 'was about to', false);
  PERFORM pg_temp.check_eq('the learner reads the fix and the seeded said row [positive control]',
    pg_temp.as_user(a, $q$ SELECT pg_temp.kinds(public.my_notebook()->'entries') $q$), 'fix:1,said:1');
  PERFORM pg_temp.check_eq('the linked teacher reads the fix and no said row',
    pg_temp.as_user(tl, format($q$ SELECT pg_temp.kinds(public.linked_student_notebook(%L)->'entries') $q$, a)), 'fix:1');
  PERFORM pg_temp.check_eq('the linked teacher still reads the summary',
    pg_temp.as_user(tl, format($q$ SELECT jsonb_array_length(public.linked_student_notebook(%L)->'summaries')::text $q$, a)), '1');
  PERFORM pg_temp.check_eq('an unlinked teacher, same course and seat: nothing',
    pg_temp.as_user(tx, format($q$ SELECT pg_temp.kinds(public.linked_student_notebook(%L)->'entries') || '/' ||
                                         jsonb_array_length(public.linked_student_notebook(%L)->'summaries') $q$, a, a)), '-/0');
  PERFORM pg_temp.check_eq('anon cannot call the teacher reader',
    pg_temp.as_role('anon', NULL, format($q$ SELECT public.linked_student_notebook(%L)::text $q$, a)), 'ERR:42501');

  -- ── 3. Grants unchanged by the re-emit ──────────────────────────────────
  PERFORM pg_temp.check_eq('_notebook_copy: no client role; linked_student_notebook: authenticated only',
    has_function_privilege('authenticated', 'public._notebook_copy(uuid)', 'EXECUTE')::text || '/' ||
    has_function_privilege('anon', 'public._notebook_copy(uuid)', 'EXECUTE')::text || '/' ||
    has_function_privilege('authenticated', 'public.linked_student_notebook(uuid)', 'EXECUTE')::text || '/' ||
    has_function_privilege('anon', 'public.linked_student_notebook(uuid)', 'EXECUTE')::text, 'false/false/true/false');

  RAISE NOTICE 'VOC-012 PASS: 141 full protocol (% asserted cells)', (SELECT t.n FROM pg_temp.tally t);
END;
$$;

ROLLBACK;
