-- ============================================================
-- supabase/verify/124_notebook_fix_explanation_backfill.sql
--
-- Full protocol for migration 124 (PROG-025, docs/decisions/0300; needs everything through 124).
-- NOT a migration: run after 124 is applied, as postgres. Seeds its own data and ROLLS BACK. A
-- failed assertion aborts with "0300 FAIL: ...".
--
-- First it prints the real table, untouched: fix rows with and without an explanation, and what a
-- re-run of the backfill would update now (0 once 124 has run). Then, on seeded rows, each row the
-- backfill must leave NULL sits beside one it must fill.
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
    RAISE EXCEPTION '0300 FAIL: % (got %, want %)', p_label, p_got, p_want;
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

CREATE FUNCTION pg_temp.finish(p_sub UUID, p_result JSONB)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT pg_temp.as_role('service_role', NULL, format(
    $q$ SELECT public.voice_analysis_finish(%L, 'I was about to leave and I have went home', %L::jsonb, 'first', 'v0', 'm', '{}'::jsonb, NULL)::text $q$,
    p_sub, p_result));
$$;

-- Two well-formed errors; mainError picks one of them.
CREATE FUNCTION pg_temp.res(p_main INTEGER)
RETURNS JSONB LANGUAGE sql AS $$
  SELECT jsonb_build_object(
    'v', 1, 'kind', 'first', 'summary', 'Sum', 'howItSounds', 'ok', 'goal', 'A goal',
    'expressionsUsed', '[]'::jsonb,
    'errors', '[{"quote":"was about","correction":"was just about","category":"other","explanation":"Not the main one.","span":{"start":2,"end":11}},
                {"quote":"I have went","correction":"I went","category":"grammar","explanation":"Past simple.","span":{"start":25,"end":36}}]'::jsonb,
    'mainError', p_main)
$$;

CREATE FUNCTION pg_temp.fix_expl(p_sub UUID)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT COALESCE(string_agg(COALESCE(explanation, '<null>'), ','), '<no fix row>')
  FROM notebook_entries WHERE submission_id = p_sub AND kind = 'fix'
$$;

DO $$
DECLARE r RECORD;
BEGIN
  RAISE NOTICE '124 real table: % fix rows, % with an explanation, % left with none',
    (SELECT count(*) FROM notebook_entries WHERE kind = 'fix'),
    (SELECT count(*) FROM notebook_entries WHERE kind = 'fix' AND explanation IS NOT NULL),
    (SELECT count(*) FROM notebook_entries WHERE kind = 'fix' AND explanation IS NULL);
  SELECT * INTO r FROM _notebook_backfill_fix_explanation();
  RAISE NOTICE '124 real table, backfill re-run: % rows updated, % fix rows left NULL', r.updated, r.left_null;
END;
$$;

DO $$
DECLARE
  a UUID := gen_random_uuid();
  cs UUID; l1 UUID; l2 UUID; l3 UUID; l4 UUID; l5 UUID;
  s_ok UUID := gen_random_uuid(); s_mis UUID := gen_random_uuid(); s_keep UUID := gen_random_uuid();
  s_hid UUID := gen_random_uuid(); s_2nd UUID := gen_random_uuid();
  real_null INTEGER := (SELECT count(*) FROM notebook_entries WHERE kind = 'fix' AND explanation IS NULL);
  r RECORD;
  doc JSONB := '[{"id":"vt1","kind":"task","type":"voice","prompt":{"paragraphs":[{"runs":[{"text":"Say it"}]}]},"maxSeconds":60}]';
BEGIN
  INSERT INTO auth.users (id, aud, role, email) VALUES (a, 'authenticated', 'authenticated', 'v124-' || a || '@verify.test');
  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url) VALUES
    ('v124-cs', 'CS', 'A2', 'published', 'self_paced', 's', 'c') RETURNING id INTO cs;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (cs, 1, 'L1', 'l1', 'anyone') RETURNING id INTO l1;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (cs, 2, 'L2', 'l2', 'anyone') RETURNING id INTO l2;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (cs, 3, 'L3', 'l3', 'anyone') RETURNING id INTO l3;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (cs, 4, 'L4', 'l4', 'anyone') RETURNING id INTO l4;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (cs, 5, 'L5', 'l5', 'anyone') RETURNING id INTO l5;
  INSERT INTO lesson_versions (lesson_id, document, source) SELECT x, doc, 'editor' FROM unnest(ARRAY[l1,l2,l3,l4,l5]) x;
  UPDATE lessons l SET published_version_id = v.id FROM lesson_versions v WHERE v.lesson_id = l.id AND l.course_id = cs;

  PERFORM pg_temp.check_eq('seed: 5 sends', pg_temp.send(a, l1, s_ok) || pg_temp.send(a, l2, s_mis)
    || pg_temp.send(a, l3, s_keep) || pg_temp.send(a, l4, s_hid) || pg_temp.send(a, l5, s_2nd),
    'ok:trueok:trueok:trueok:trueok:true');
  PERFORM pg_temp.check_eq('seed: 5 finishes (s_2nd names the second error)',
    pg_temp.finish(s_ok, pg_temp.res(1)) || pg_temp.finish(s_mis, pg_temp.res(1)) || pg_temp.finish(s_keep, pg_temp.res(1))
    || pg_temp.finish(s_hid, pg_temp.res(1)) || pg_temp.finish(s_2nd, pg_temp.res(0)), 'truetruetruetruetrue');

  -- Make them look like rows copied before 123: explanation NULL. s_mis's correction no longer
  -- matches its analysis; s_keep already has one; s_hid's analysis is hidden afterwards by hand
  -- (the real hide deletes the row; this stands for a row the hide's delete did not reach).
  UPDATE notebook_entries SET explanation = NULL WHERE kind = 'fix' AND submission_id IN (s_ok, s_mis, s_hid, s_2nd);
  UPDATE notebook_entries SET correction = 'I did go' WHERE kind = 'fix' AND submission_id = s_mis;
  UPDATE notebook_entries SET explanation = 'Kept.' WHERE kind = 'fix' AND submission_id = s_keep;
  UPDATE voice_analyses SET hidden_at = now() WHERE submission_id = s_hid;
  PERFORM pg_temp.check_eq('before: ok/mis/keep/hid/2nd',
    pg_temp.fix_expl(s_ok) || ' ' || pg_temp.fix_expl(s_mis) || ' ' || pg_temp.fix_expl(s_keep) || ' ' ||
    pg_temp.fix_expl(s_hid) || ' ' || pg_temp.fix_expl(s_2nd), '<null> <null> Kept. <null> <null>');

  SELECT * INTO r FROM _notebook_backfill_fix_explanation();
  PERFORM pg_temp.check_eq('backfill: updated (s_ok and s_2nd only)', r.updated::text, '2');
  PERFORM pg_temp.check_eq('backfill: left NULL = the real table''s + s_mis + s_hid', r.left_null::text, (real_null + 2)::text);
  PERFORM pg_temp.check_eq('matching row filled with the main error''s explanation [positive control]', pg_temp.fix_expl(s_ok), 'Past simple.');
  PERFORM pg_temp.check_eq('renumbering: mainError 0 takes the first error''s explanation [positive control]', pg_temp.fix_expl(s_2nd), 'Not the main one.');
  PERFORM pg_temp.check_eq('a row whose correction does not match its analysis stays NULL', pg_temp.fix_expl(s_mis), '<null>');
  PERFORM pg_temp.check_eq('an existing explanation is not overwritten', pg_temp.fix_expl(s_keep), 'Kept.');
  PERFORM pg_temp.check_eq('a hidden analysis gives nothing', pg_temp.fix_expl(s_hid), '<null>');

  SELECT * INTO r FROM _notebook_backfill_fix_explanation();
  PERFORM pg_temp.check_eq('re-run updates nothing', r.updated::text, '0');
  PERFORM pg_temp.check_eq('backfill: no client role',
    has_function_privilege('authenticated', 'public._notebook_backfill_fix_explanation()', 'EXECUTE')::text || '/' ||
    has_function_privilege('anon', 'public._notebook_backfill_fix_explanation()', 'EXECUTE')::text, 'false/false');

  RAISE NOTICE '0300 PASS: 124 full protocol (% asserted cells)', (SELECT t.n FROM pg_temp.tally t);
END;
$$;

ROLLBACK;
