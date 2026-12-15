-- ============================================================
-- supabase/verify/133_voice_exercise_counts.sql
--
-- VOICE-019 full protocol for migration 133 (needs everything through 133). NOT a
-- migration: run after 133 is applied, as postgres. Seeds its own data and ROLLS BACK.
-- A failed assertion aborts with "VOICE-019 FAIL: ...". Every denial is paired with a
-- positive control.
--
-- Callers: ed (editor of the cohort course CC); ed2 (editor of the self-paced course
-- CS only); en (enrolled in CC's run, one weekly take vt1 and one checked exercise take
-- ex1); s (no enrolment, a self-paced exercise take and a self-paced weekly take on CS).
-- Takes are inserted directly: this checks the three readers, not the send path (114's
-- verify covers submit_voice_recording).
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

CREATE TEMP TABLE pg_temp.tally (n INTEGER NOT NULL);
INSERT INTO pg_temp.tally VALUES (0);

CREATE FUNCTION pg_temp.check_eq(p_label TEXT, p_got TEXT, p_want TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  UPDATE pg_temp.tally SET n = n + 1;
  RAISE NOTICE '% -> got % (want %)', p_label, p_got, p_want;
  IF p_got IS DISTINCT FROM p_want THEN
    RAISE EXCEPTION 'VOICE-019 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

-- learner_roster as p_caller for one learner on one course: 'sent/answered' per row,
-- comma-joined; NULL when no row.
CREATE FUNCTION pg_temp.roster(p_caller UUID, p_course UUID, p_user UUID)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT pg_temp.as_user(p_caller, format(
    $q$ SELECT string_agg(voices_sent || '/' || voices_answered, ',') FROM public.learner_roster(%L) WHERE user_id = %L $q$,
    p_course, p_user));
$$;

-- learner_lessons as p_caller: 'sent/answered' for one lesson; NULL when no row.
CREATE FUNCTION pg_temp.lessons(p_caller UUID, p_user UUID, p_lesson UUID)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT pg_temp.as_user(p_caller, format(
    $q$ SELECT string_agg(voices_sent || '/' || voices_answered || ':' || opened, ',') FROM public.learner_lessons(%L) WHERE lesson_id = %L $q$,
    p_user, p_lesson));
$$;

-- learner_recordings as p_caller: 'block:single_check' per take, by block id.
CREATE FUNCTION pg_temp.recordings(p_caller UUID, p_user UUID)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT pg_temp.as_user(p_caller, format(
    $q$ SELECT string_agg(block_id || ':' || single_check, ',' ORDER BY block_id) FROM public.learner_recordings(%L) $q$,
    p_user));
$$;

CREATE FUNCTION pg_temp.feedback(p_user UUID, p_sub UUID, p_publish BOOLEAN)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT pg_temp.as_user(p_user, format(
    $q$ SELECT COALESCE(public.save_voice_feedback(%L, '{"paragraphs":[{"runs":[{"text":"Nice"}]}]}'::jsonb, %L)->>'error', 'ok') $q$,
    p_sub, p_publish));
$$;

DO $$
DECLARE
  u_ed  UUID := gen_random_uuid();  u_ed2 UUID := gen_random_uuid();
  u_en  UUID := gen_random_uuid();  u_s   UUID := gen_random_uuid();
  cc UUID; cs UUID; lc UUID; ls UUID; vc UUID; vc2 UUID; vs UUID; rc UUID; en_id UUID;
  doc JSONB := '[
    {"id":"ex1","kind":"task","type":"voice","prompt":[{"text":"Say it"}],"maxSeconds":60,"singleCheck":true},
    {"id":"vt1","kind":"task","type":"voice","prompt":[{"text":"Say it"}],"maxSeconds":60}
  ]';
  -- The same blocks with the roles swapped: ex1 a plain task, vt1 an exercise.
  doc2 JSONB := '[
    {"id":"ex1","kind":"task","type":"voice","prompt":[{"text":"Say it"}],"maxSeconds":60},
    {"id":"vt1","kind":"task","type":"voice","prompt":[{"text":"Say it"}],"maxSeconds":60,"singleCheck":true}
  ]';
  t_week UUID := gen_random_uuid(); t_ex UUID := gen_random_uuid();
  t_sex  UUID := gen_random_uuid(); t_swk UUID := gen_random_uuid();
BEGIN
  INSERT INTO auth.users (id, aud, role, email)
  SELECT x, 'authenticated', 'authenticated', 'v133-' || x || '@verify.test'
  FROM unnest(ARRAY[u_ed, u_ed2, u_en, u_s]) x;

  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url)
    VALUES ('v133-cc', 'CC', 'B1', 'published', 'cohort', 's', 'c') RETURNING id INTO cc;
  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url)
    VALUES ('v133-cs', 'CS', 'A2', 'published', 'self_paced', 's', 'c') RETURNING id INTO cs;
  INSERT INTO course_editors (course_id, user_id, granted_by) VALUES (cc, u_ed, u_ed), (cs, u_ed2, u_ed2);
  INSERT INTO author_seats (user_id, kind, public_name, expires_at, granted_by) VALUES
    (u_ed, 'teacher', 'Ed', NULL, u_ed), (u_ed2, 'teacher', 'Ed2', NULL, u_ed2);

  INSERT INTO lessons (course_id, ordinal, title, slug, access_level, week) VALUES (cc, 1, 'LC', 'lc', 'entitled', 1) RETURNING id INTO lc;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (cs, 1, 'LS', 'ls', 'anyone') RETURNING id INTO ls;
  INSERT INTO lesson_versions (lesson_id, document, source) VALUES (lc, doc, 'editor') RETURNING id INTO vc;
  INSERT INTO lesson_versions (lesson_id, document, source) VALUES (ls, doc, 'editor') RETURNING id INTO vs;
  UPDATE lessons SET published_version_id = vc WHERE id = lc;
  UPDATE lessons SET published_version_id = vs WHERE id = ls;

  INSERT INTO course_runs (course_id, title, starts_at, ends_at)
    VALUES (cc, 'RC', now() - interval '2 days', now() + interval '26 days') RETURNING id INTO rc;
  INSERT INTO run_enrolments (run_id, user_id, tier) VALUES (rc, u_en, 'basic') RETURNING id INTO en_id;

  INSERT INTO voice_submissions (id, enrolment_id, user_id, course_id, lesson_id, block_id, lesson_version_id, object_name, content_type) VALUES
    (t_week, en_id, u_en, cc, lc, 'vt1', vc, 'v133/' || t_week, 'audio/webm'),
    (t_ex,   en_id, u_en, cc, lc, 'ex1', vc, 'v133/' || t_ex,   'audio/webm'),
    (t_sex,  NULL,  u_s,  cs, ls, 'ex1', vs, 'v133/' || t_sex,  'audio/webm'),
    (t_swk,  NULL,  u_s,  cs, ls, 'vt1', vs, 'v133/' || t_swk,  'audio/webm');

  PERFORM pg_temp.check_eq('seed: 2 courses, 1 enrolment, 4 takes of which 2 are on an exercise block of their own version',
    (SELECT count(*) FROM courses WHERE slug LIKE 'v133-%')::text || '/' ||
    (SELECT count(*) FROM run_enrolments WHERE run_id = rc)::text || '/' ||
    (SELECT count(*) FROM voice_submissions WHERE course_id IN (cc, cs))::text || '/' ||
    (SELECT count(*) FROM voice_submissions s WHERE s.course_id IN (cc, cs)
       AND public._voice_take_is_exercise(s.lesson_version_id, s.block_id))::text, '2/1/4/2');

  -- ── 0. Static facts -------------------------------------------------------
  PERFORM pg_temp.check_eq('authenticated may execute the three readers, anon none, and no app role the helper',
    has_function_privilege('authenticated', 'public.learner_roster(uuid,uuid)', 'EXECUTE')::text || '/' ||
    has_function_privilege('authenticated', 'public.learner_lessons(uuid)', 'EXECUTE')::text || '/' ||
    has_function_privilege('authenticated', 'public.learner_recordings(uuid)', 'EXECUTE')::text || '/' ||
    has_function_privilege('anon', 'public.learner_roster(uuid,uuid)', 'EXECUTE')::text || '/' ||
    has_function_privilege('anon', 'public.learner_lessons(uuid)', 'EXECUTE')::text || '/' ||
    has_function_privilege('anon', 'public.learner_recordings(uuid)', 'EXECUTE')::text || '/' ||
    has_function_privilege('anon', 'public._voice_take_is_exercise(uuid,text)', 'EXECUTE')::text || '/' ||
    has_function_privilege('authenticated', 'public._voice_take_is_exercise(uuid,text)', 'EXECUTE')::text,
    'true/true/true/false/false/false/false/false');
  PERFORM pg_temp.check_eq('anon calling learner_recordings: permission denied',
    pg_temp.as_anon(format($q$ SELECT count(*)::text FROM public.learner_recordings(%L) $q$, u_en)), 'ERR:42501');

  -- ── 1. learner_roster -----------------------------------------------------
  PERFORM pg_temp.check_eq('ed: en''s row counts the weekly take only (1 sent, 0 answered)',
    pg_temp.roster(u_ed, cc, u_en), '1/0');
  PERFORM pg_temp.check_eq('ed: en still opened the lesson (the exercise take is activity)',
    pg_temp.as_user(u_ed, format($q$ SELECT lessons_opened::text FROM public.learner_roster(%L) WHERE user_id = %L $q$, cc, u_en)), '1');
  PERFORM pg_temp.check_eq('ed2 (not an editor of CC): no row for en on CC',
    COALESCE(pg_temp.roster(u_ed2, cc, u_en), 'none'), 'none');
  PERFORM pg_temp.check_eq('ed2 with no course filter: still no row for en',
    COALESCE(pg_temp.roster(u_ed2, NULL, u_en), 'none'), 'none');
  PERFORM pg_temp.check_eq('positive control: ed2 sees s on CS, self-paced, 0/0 as before 133 (no enrolment)',
    pg_temp.roster(u_ed2, cs, u_s), '0/0');
  PERFORM pg_temp.check_eq('s on CS is still a learner who opened the lesson (self-paced takes unchanged)',
    pg_temp.as_user(u_ed2, format($q$ SELECT (enrolment_id IS NULL)::text || ':' || lessons_opened FROM public.learner_roster(%L) WHERE user_id = %L $q$, cs, u_s)), 'true:1');

  -- ── 2. The positive control: the weekly take, answered --------------------
  PERFORM pg_temp.check_eq('ed saves a draft on the weekly take', pg_temp.feedback(u_ed, t_week, false), 'ok');
  PERFORM pg_temp.check_eq('a draft does not answer it: 1/0', pg_temp.roster(u_ed, cc, u_en), '1/0');
  PERFORM pg_temp.check_eq('ed publishes the weekly take''s feedback', pg_temp.feedback(u_ed, t_week, true), 'ok');
  PERFORM pg_temp.check_eq('published: 1/1', pg_temp.roster(u_ed, cc, u_en), '1/1');
  PERFORM pg_temp.check_eq('the exercise take still refuses written feedback (114, unchanged)',
    pg_temp.feedback(u_ed, t_ex, true), 'ai_only_task');

  -- ── 3. learner_lessons ----------------------------------------------------
  PERFORM pg_temp.check_eq('ed: LC for en is 1 sent / 1 answered, opened',
    pg_temp.lessons(u_ed, u_en, lc), '1/1:true');
  PERFORM pg_temp.check_eq('ed2: no LC row for en',
    COALESCE(pg_temp.lessons(u_ed2, u_en, lc), 'none'), 'none');
  PERFORM pg_temp.check_eq('positive control: ed2 sees LS for s: the weekly take counted, the exercise not, opened',
    pg_temp.lessons(u_ed2, u_s, ls), '1/0:true');

  -- ── 4. learner_recordings -------------------------------------------------
  PERFORM pg_temp.check_eq('ed: both of en''s takes, the exercise marked',
    pg_temp.recordings(u_ed, u_en), 'ex1:true,vt1:false');
  PERFORM pg_temp.check_eq('ed2: none of en''s takes',
    COALESCE(pg_temp.recordings(u_ed2, u_en), 'none'), 'none');
  PERFORM pg_temp.check_eq('ed2: s''s self-paced takes are not listed (064''s enrolment join, unchanged)',
    COALESCE(pg_temp.recordings(u_ed2, u_s), 'none'), 'none');

  -- ── 5. A lesson version edited after the take -----------------------------
  -- v2 swaps the roles: ex1 becomes a plain task, vt1 an exercise. Every count must
  -- keep reading the takes' own version (vc).
  INSERT INTO lesson_versions (lesson_id, document, source) VALUES (lc, doc2, 'editor') RETURNING id INTO vc2;
  UPDATE lessons SET published_version_id = vc2 WHERE id = lc;
  PERFORM pg_temp.check_eq('LC now publishes v2 (roles swapped)',
    (SELECT (published_version_id = vc2)::text FROM lessons WHERE id = lc), 'true');
  PERFORM pg_temp.check_eq('after the edit: roster still 1/1', pg_temp.roster(u_ed, cc, u_en), '1/1');
  PERFORM pg_temp.check_eq('after the edit: learner_lessons still 1/1', pg_temp.lessons(u_ed, u_en, lc), '1/1:true');
  PERFORM pg_temp.check_eq('after the edit: recordings still mark ex1, not vt1',
    pg_temp.recordings(u_ed, u_en), 'ex1:true,vt1:false');
  -- And a take recorded against v2 follows v2: a second enrolee on the same run sends
  -- vt1, an exercise in v2.
  DECLARE
    u_en2 UUID := gen_random_uuid(); en2_id UUID; t2 UUID := gen_random_uuid();
  BEGIN
    INSERT INTO auth.users (id, aud, role, email) VALUES (u_en2, 'authenticated', 'authenticated', 'v133-' || u_en2 || '@verify.test');
    INSERT INTO run_enrolments (run_id, user_id, tier) VALUES (rc, u_en2, 'basic') RETURNING id INTO en2_id;
    INSERT INTO voice_submissions (id, enrolment_id, user_id, course_id, lesson_id, block_id, lesson_version_id, object_name, content_type)
      VALUES (t2, en2_id, u_en2, cc, lc, 'vt1', vc2, 'v133/' || t2, 'audio/webm');
    PERFORM pg_temp.check_eq('en2''s vt1 take on v2 (an exercise there): 0/0, marked',
      pg_temp.roster(u_ed, cc, u_en2) || '|' || pg_temp.recordings(u_ed, u_en2), '0/0|vt1:true');
  END;

  RAISE NOTICE 'VOICE-019 PASS: 133 full protocol (% asserted cells)', (SELECT n FROM pg_temp.tally);
END $$;

ROLLBACK;
