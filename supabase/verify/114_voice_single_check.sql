-- ============================================================
-- supabase/verify/114_voice_single_check.sql
--
-- Full protocol for migration 114 (docs/decisions/0261, step 2). Needs everything
-- through 114. NOT a migration: run as postgres after 114 is applied. It seeds its
-- own data and ROLLS BACK. A failed assertion aborts with "VOICE-0261 FAIL: ...".
-- Every denial is paired with a positive control: the same call on a weekly task, by
-- another learner, or after the check came back.
--
-- Callers:
--   s    self-paced learner on CS;  s2 a second self-paced learner (control)
--   en   cohort learner on CC;  enc cohort learner whose day is full (10 counted in 24 h)
--   ent  cohort learner whose exercise and weekly task each hold 3 counted sends
--   ed   editor of CS (active seat);  edc editor of CC (active seat)
-- Courses: CS (self-paced, lesson LA anyone), CC (cohort, lesson LCA anyone, run RC in
-- progress). Each published lesson holds two voice blocks: "ex1" with singleCheck true
-- and "vt1", a weekly task.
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

CREATE FUNCTION pg_temp.as_service(p_sql TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE v TEXT;
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
  PERFORM set_config('role', 'service_role', true);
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
    RAISE EXCEPTION 'VOICE-0261 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

-- submit_voice_recording as p_user on one block, with a fresh object:
--   'ok:<slot>:<analysed>', the RPC's error code, 'PT429|<detail>|<hint>', or 'ERR:<sqlstate>'.
CREATE FUNCTION pg_temp.send(p_user UUID, p_course UUID, p_lesson UUID, p_block TEXT, p_sub UUID)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
  v_obj TEXT := p_course::text || '/' || p_user::text || '/' || p_sub::text || '.webm';
  r     JSONB;
  d     TEXT;
  h     TEXT;
BEGIN
  INSERT INTO storage.objects (bucket_id, name, owner_id, metadata)
  VALUES ('voice-recordings', v_obj, p_user::text, '{"mimetype":"audio/webm","size":1234}'::jsonb);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('role', 'authenticated', true);
  SELECT public.submit_voice_recording(p_sub, p_lesson, p_block, v_obj) INTO r;
  PERFORM set_config('role', 'postgres', true);
  RETURN CASE WHEN r->>'ok' = 'true' THEN 'ok:' || (r->>'slot') || ':' || (r->>'analysed') ELSE r->>'error' END;
EXCEPTION WHEN OTHERS THEN
  GET STACKED DIAGNOSTICS d = PG_EXCEPTION_DETAIL, h = PG_EXCEPTION_HINT;
  PERFORM set_config('role', 'postgres', true);
  RETURN CASE WHEN SQLSTATE = 'PT429' THEN 'PT429|' || COALESCE(d, '') || '|' || COALESCE(h, '') ELSE 'ERR:' || SQLSTATE END;
END;
$$;

CREATE FUNCTION pg_temp.finish(p_sub UUID)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT pg_temp.as_service(format(
    $q$ SELECT public.voice_analysis_finish(%L, 'hello world', '{"highlights":[]}'::jsonb, 'first', 'first-v1', 'claude-sonnet-5-5', '{"in":1}'::jsonb)::text $q$, p_sub));
$$;

CREATE FUNCTION pg_temp.hide(p_user UUID, p_sub UUID)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT pg_temp.as_user(p_user, format(
    $q$ SELECT COALESCE(r->>'error', 'ok') FROM (SELECT public.hide_voice_analysis(%L) AS r) x $q$, p_sub));
$$;

CREATE FUNCTION pg_temp.feedback(p_user UUID, p_sub UUID)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT pg_temp.as_user(p_user, format(
    $q$ SELECT COALESCE(public.save_voice_feedback(%L, '{"paragraphs":[{"runs":[{"text":"Nice"}]}]}'::jsonb, false)->>'error', 'ok') $q$, p_sub));
$$;

DO $$
DECLARE
  u_s   UUID := gen_random_uuid();  u_s2  UUID := gen_random_uuid();
  u_en  UUID := gen_random_uuid();  u_enc UUID := gen_random_uuid();
  u_ent UUID := gen_random_uuid();
  u_ed  UUID := gen_random_uuid();  u_edc UUID := gen_random_uuid();
  cs UUID; cc UUID; la UUID; lca UUID; lce UUID; va UUID; vca UUID; vce UUID; rc UUID;
  doc JSONB := '[
    {"id":"ex1","kind":"task","type":"voice","prompt":[{"text":"Say it"}],"maxSeconds":60,"singleCheck":true},
    {"id":"vt1","kind":"task","type":"voice","prompt":[{"text":"Say it"}],"maxSeconds":60}
  ]';
  k1 UUID := gen_random_uuid(); k2 UUID := gen_random_uuid(); k3 UUID := gen_random_uuid();
  k4 UUID := gen_random_uuid(); k5 UUID := gen_random_uuid(); k6 UUID := gen_random_uuid();
  w1 UUID := gen_random_uuid(); w2 UUID := gen_random_uuid();
  e1 UUID := gen_random_uuid(); e2 UUID := gen_random_uuid(); ev UUID := gen_random_uuid();
  v_exp TEXT;
  i INTEGER;
BEGIN
  INSERT INTO auth.users (id, aud, role, email)
  SELECT x, 'authenticated', 'authenticated', 'v114-' || x || '@verify.test'
  FROM unnest(ARRAY[u_s, u_s2, u_en, u_enc, u_ent, u_ed, u_edc]) x;

  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url)
    VALUES ('v114-cs', 'CS', 'A2', 'published', 'self_paced', 's', 'c') RETURNING id INTO cs;
  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url)
    VALUES ('v114-cc', 'CC', 'B2', 'published', 'cohort', 's', 'c') RETURNING id INTO cc;
  INSERT INTO course_editors (course_id, user_id, granted_by) VALUES (cs, u_ed, u_ed), (cc, u_edc, u_edc);
  INSERT INTO author_seats (user_id, kind, public_name, expires_at, granted_by) VALUES
    (u_ed, 'teacher', 'Ed', NULL, u_ed), (u_edc, 'teacher', 'Edc', NULL, u_edc);

  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (cs, 1, 'LA', 'la', 'anyone') RETURNING id INTO la;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (cc, 1, 'LCA', 'lca', 'anyone') RETURNING id INTO lca;
  -- A run needs at least one scheduled (entitled, week-numbered) lesson in the course.
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level, week) VALUES (cc, 2, 'LCE', 'lce', 'entitled', 1) RETURNING id INTO lce;
  INSERT INTO lesson_versions (lesson_id, document, source) VALUES (la, doc, 'editor') RETURNING id INTO va;
  INSERT INTO lesson_versions (lesson_id, document, source) VALUES (lca, doc, 'editor') RETURNING id INTO vca;
  INSERT INTO lesson_versions (lesson_id, document, source) VALUES (lce, doc, 'editor') RETURNING id INTO vce;
  UPDATE lessons SET published_version_id = va WHERE id = la;
  UPDATE lessons SET published_version_id = vca WHERE id = lca;
  UPDATE lessons SET published_version_id = vce WHERE id = lce;

  INSERT INTO course_runs (course_id, title, starts_at, ends_at)
    VALUES (cc, 'RC', now() - interval '2 days', now() + interval '26 days') RETURNING id INTO rc;
  INSERT INTO run_enrolments (run_id, user_id, tier) VALUES (rc, u_en, 'basic'), (rc, u_enc, 'basic'), (rc, u_ent, 'basic');

  PERFORM pg_temp.check_eq('seed: 2 courses, 3 published lessons with an exercise block each, 3 enrolments',
    (SELECT count(*) FROM courses WHERE slug LIKE 'v114-%')::text || '/' ||
    (SELECT count(*) FROM lessons l JOIN lesson_versions v ON v.id = l.published_version_id
       WHERE l.course_id IN (cs, cc) AND v.document @> '[{"id":"ex1","singleCheck":true}]')::text || '/' ||
    (SELECT count(*) FROM run_enrolments WHERE run_id = rc)::text, '2/3/3');

  -- ── 0. Static facts -------------------------------------------------------
  PERFORM pg_temp.check_eq('signatures unchanged: authenticated may execute all three, anon none',
    has_function_privilege('authenticated', 'public.submit_voice_recording(uuid,uuid,text,text)', 'EXECUTE')::text || '/' ||
    has_function_privilege('authenticated', 'public.review_queue(uuid,uuid,integer,text)', 'EXECUTE')::text || '/' ||
    has_function_privilege('authenticated', 'public.save_voice_feedback(uuid,jsonb,boolean)', 'EXECUTE')::text || '/' ||
    has_function_privilege('anon', 'public.submit_voice_recording(uuid,uuid,text,text)', 'EXECUTE')::text || '/' ||
    has_function_privilege('anon', 'public.review_queue(uuid,uuid,integer,text)', 'EXECUTE')::text || '/' ||
    has_function_privilege('anon', 'public.save_voice_feedback(uuid,jsonb,boolean)', 'EXECUTE')::text,
    'true/true/true/false/false/false');

  -- ── 1. Self-paced: one check per exercise ---------------------------------
  PERFORM pg_temp.check_eq('s checks ex1: accepted and analysed', pg_temp.send(u_s, cs, la, 'ex1', k1), 'ok:self_paced:true');
  PERFORM pg_temp.check_eq('s checks ex1 again while the analysis is pending: already_checked',
    pg_temp.send(u_s, cs, la, 'ex1', k2), 'already_checked');
  PERFORM pg_temp.check_eq('after the refusal: one take (k1), one ledger row, one analysis, nothing queued for deletion',
    (SELECT count(*)::text || ':' || bool_and(id = k1)::text FROM voice_submissions WHERE user_id = u_s AND block_id = 'ex1') || '/' ||
    (SELECT count(*)::text FROM voice_analysis_sends WHERE user_id = u_s AND block_id = 'ex1') || '/' ||
    (SELECT count(*)::text FROM voice_analyses WHERE submission_id = k1) || '/' ||
    (SELECT count(*)::text FROM voice_object_deletions WHERE object_name LIKE cs::text || '/' || u_s::text || '/%'), '1:true/1/1/0');
  PERFORM pg_temp.check_eq('the current take sent again is still duplicate_submission, not already_checked',
    pg_temp.as_user(u_s, format($q$ SELECT public.submit_voice_recording(%L, %L, 'ex1', %L)->>'error' $q$,
      k1, la, (SELECT object_name FROM voice_submissions WHERE id = k1))), 'duplicate_submission');
  PERFORM pg_temp.check_eq('positive control: s on the weekly task vt1, twice: both accepted (replace until feedback)',
    pg_temp.send(u_s, cs, la, 'vt1', w1) || '/' || pg_temp.send(u_s, cs, la, 'vt1', w2), 'ok:self_paced:true/ok:self_paced:true');
  PERFORM pg_temp.check_eq('positive control: another learner checks ex1', pg_temp.send(u_s2, cs, la, 'ex1', gen_random_uuid()), 'ok:self_paced:true');

  PERFORM pg_temp.check_eq('finish k1', pg_temp.finish(k1), 'true');
  PERFORM pg_temp.check_eq('s checks ex1 after the analysis is done: already_checked', pg_temp.send(u_s, cs, la, 'ex1', k3), 'already_checked');

  -- ── 2. The check comes back: hidden, failed, paused -----------------------
  PERFORM pg_temp.check_eq('ed hides k1''s analysis', pg_temp.hide(u_ed, k1), 'ok');
  PERFORM pg_temp.check_eq('after the hide: s checks again, accepted', pg_temp.send(u_s, cs, la, 'ex1', k4), 'ok:self_paced:true');
  PERFORM pg_temp.check_eq('the hidden take was replaced: one take (k4), k1''s object queued as replaced',
    (SELECT count(*)::text || ':' || bool_and(id = k4)::text FROM voice_submissions WHERE user_id = u_s AND block_id = 'ex1') || '/' ||
    (SELECT count(*)::text FROM voice_object_deletions WHERE object_name = cs::text || '/' || u_s::text || '/' || k1::text || '.webm' AND reason = 'replaced'), '1:true/1');

  PERFORM pg_temp.check_eq('k4''s analysis fails', pg_temp.as_service(format($q$ SELECT public.voice_analysis_fail(%L, 'stt_error')::text $q$, k4)), 'true');
  PERFORM pg_temp.check_eq('after a failure: s checks again, accepted', pg_temp.send(u_s, cs, la, 'ex1', k5), 'ok:self_paced:true');

  PERFORM pg_temp.check_eq('k5''s pending analysis is dropped as paused', pg_temp.as_service(format($q$ SELECT public.voice_analysis_pause(%L)::text $q$, k5)), 'true');
  PERFORM pg_temp.check_eq('after a pause: s checks again, accepted', pg_temp.send(u_s, cs, la, 'ex1', k6), 'ok:self_paced:true');
  PERFORM pg_temp.check_eq('and is closed again while k6 is pending', pg_temp.send(u_s, cs, la, 'ex1', gen_random_uuid()), 'already_checked');

  -- ── 3. Cohort: one check, and never accepted without an analysis ----------
  PERFORM pg_temp.check_eq('en checks ex1 on the cohort course: accepted and analysed', pg_temp.send(u_en, cc, lca, 'ex1', e1), 'ok:enrolment:true');
  PERFORM pg_temp.check_eq('en checks ex1 again: already_checked', pg_temp.send(u_en, cc, lca, 'ex1', e2), 'already_checked');
  PERFORM pg_temp.check_eq('positive control: en on the weekly task vt1', pg_temp.send(u_en, cc, lca, 'vt1', ev), 'ok:enrolment:true');

  -- enc: 10 counted analyses in the window (2..20 h ago); the oldest leaves it in 4 h.
  FOR i IN 1..10 LOOP
    INSERT INTO voice_analysis_sends (user_id, lesson_id, block_id, submission_id, slot, created_at)
      VALUES (u_enc, lca, 'x' || i, gen_random_uuid(), 'enrolment', now() - make_interval(hours => i * 2));
  END LOOP;
  v_exp := (SELECT to_char((min(created_at) + interval '24 hours') AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
              FROM voice_analysis_sends WHERE user_id = u_enc);
  PERFORM pg_temp.check_eq('enc (day full) checks ex1: refused, daily_cap, hint = when the oldest leaves the window',
    pg_temp.send(u_enc, cc, lca, 'ex1', gen_random_uuid()), 'PT429|daily_cap|' || v_exp);
  PERFORM pg_temp.check_eq('enc: nothing written by the refusal (ledger 10, no take on ex1)',
    (SELECT count(*)::text FROM voice_analysis_sends WHERE user_id = u_enc) || '/' ||
    (SELECT count(*)::text FROM voice_submissions WHERE user_id = u_enc AND block_id = 'ex1'), '10/0');
  PERFORM pg_temp.check_eq('positive control: enc on the weekly task is accepted without an analysis (096''s cohort rule)',
    pg_temp.send(u_enc, cc, lca, 'vt1', gen_random_uuid()), 'ok:enrolment:false');

  -- ent: 3 counted sends on each task already (a direct ledger seed).
  FOR i IN 1..3 LOOP
    INSERT INTO voice_analysis_sends (user_id, lesson_id, block_id, submission_id, slot)
      VALUES (u_ent, lca, 'ex1', gen_random_uuid(), 'enrolment'), (u_ent, lca, 'vt1', gen_random_uuid(), 'enrolment');
  END LOOP;
  PERFORM pg_temp.check_eq('ent (task cap full) checks ex1: refused, task_cap',
    pg_temp.send(u_ent, cc, lca, 'ex1', gen_random_uuid()), 'PT429|task_cap|');
  PERFORM pg_temp.check_eq('positive control: ent on the weekly task is accepted without an analysis',
    pg_temp.send(u_ent, cc, lca, 'vt1', gen_random_uuid()), 'ok:enrolment:false');

  -- ── 4. The review queue and written feedback ------------------------------
  PERFORM pg_temp.check_eq('review_queue as edc: no exercise row for anyone, on either lesson',
    pg_temp.as_user(u_edc, format($q$ SELECT count(*)::text FROM public.review_queue(%L) WHERE block_id = 'ex1' $q$, cc)), '0');
  PERFORM pg_temp.check_eq('positive control: review_queue as edc lists the weekly task on LCA for all 3 enrolees',
    pg_temp.as_user(u_edc, format($q$ SELECT count(*)::text FROM public.review_queue(%L) WHERE block_id = 'vt1' AND lesson_id = %L $q$, cc, lca)), '3');
  PERFORM pg_temp.check_eq('review_queue waiting as edc: en''s weekly take, not the exercise',
    pg_temp.as_user(u_edc, format($q$ SELECT string_agg(block_id, ',') FROM public.review_queue(NULL, NULL, NULL, 'waiting') WHERE user_id = %L $q$, u_en)), 'vt1');
  PERFORM pg_temp.check_eq('save_voice_feedback on en''s exercise take: ai_only_task', pg_temp.feedback(u_edc, e1), 'ai_only_task');
  PERFORM pg_temp.check_eq('positive control: save_voice_feedback on en''s weekly take: ok', pg_temp.feedback(u_edc, ev), 'ok');
  PERFORM pg_temp.check_eq('save_voice_feedback by a non-editor on the exercise take: forbidden, not ai_only_task',
    pg_temp.feedback(u_ed, e1), 'forbidden');
  PERFORM pg_temp.check_eq('no feedback row was written for the exercise take',
    (SELECT count(*)::text FROM voice_feedback WHERE submission_id = e1), '0');

  RAISE NOTICE 'VOICE-0261 PASS: 114 full protocol (% asserted cells)', (SELECT n FROM pg_temp.tally);
END $$;

ROLLBACK;
