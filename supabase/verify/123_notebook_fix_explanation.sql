-- ============================================================
-- supabase/verify/123_notebook_fix_explanation.sql
--
-- Full protocol for migration 123 (PROG-025, docs/decisions/0300; needs everything through 123).
-- NOT a migration: run after 123 is applied, as postgres. Seeds its own data and ROLLS BACK. A
-- failed assertion aborts with "0300 FAIL: ...". Every denial has its positive control beside it.
-- Adapted for 141 (VOC-012): the copy writes no said row; the shape check on said is unchanged.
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

-- Runs one statement as postgres; 'ok' or the SQLSTATE it raised.
CREATE FUNCTION pg_temp.try(p_sql TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RETURN 'ok';
EXCEPTION WHEN OTHERS THEN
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

-- 115's stored result with the main error's explanation given.
CREATE FUNCTION pg_temp.res(p_expl TEXT)
RETURNS JSONB LANGUAGE sql AS $$
  SELECT jsonb_build_object(
    'v', 1, 'kind', 'first', 'summary', 'Sum', 'howItSounds', 'ok', 'goal', 'A goal',
    'expressionsUsed', '[{"expression":"be about to","quote":"was about to","exact":false,"span":{"start":2,"end":14}}]'::jsonb,
    'errors', jsonb_build_array(jsonb_build_object('quote', 'I have went', 'correction', 'I went',
      'category', 'grammar', 'explanation', p_expl, 'span', '{"start":25,"end":36}'::jsonb)),
    'mainError', 0)
$$;

CREATE FUNCTION pg_temp.fix_expl(p_sub UUID)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT COALESCE(string_agg(COALESCE(explanation, '<null>'), ','), '<no fix row>')
  FROM notebook_entries WHERE submission_id = p_sub AND kind = 'fix'
$$;

DO $$
DECLARE
  a UUID := gen_random_uuid(); tl UUID := gen_random_uuid(); tx UUID := gen_random_uuid();
  cs UUID; l1 UUID; l2 UUID; l3 UUID; l4 UUID;
  s1 UUID := gen_random_uuid(); s_ws UUID := gen_random_uuid();
  s_long UUID := gen_random_uuid(); s_hide UUID := gen_random_uuid();
  doc JSONB := '[{"id":"vt1","kind":"task","type":"voice","prompt":{"paragraphs":[{"runs":[{"text":"Say it"}]}]},"maxSeconds":60}]';
BEGIN
  PERFORM pg_temp.check_eq('column: notebook_entries.explanation is a nullable text',
    (SELECT data_type || '/' || is_nullable FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'notebook_entries' AND column_name = 'explanation'), 'text/YES');

  INSERT INTO auth.users (id, aud, role, email)
  SELECT x, 'authenticated', 'authenticated', 'v123-' || x || '@verify.test' FROM unnest(ARRAY[a, tl, tx]) x;
  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url) VALUES
    ('v123-cs', 'CS', 'A2', 'published', 'self_paced', 's', 'c') RETURNING id INTO cs;
  INSERT INTO course_editors (course_id, user_id, granted_by) VALUES (cs, tl, tl), (cs, tx, tx);
  INSERT INTO author_seats (user_id, kind, public_name, granted_by) VALUES (tl, 'teacher', 'Tl', tl), (tx, 'teacher', 'Tx', tx);
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (cs, 1, 'L1', 'l1', 'anyone') RETURNING id INTO l1;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (cs, 2, 'L2', 'l2', 'anyone') RETURNING id INTO l2;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (cs, 3, 'L3', 'l3', 'anyone') RETURNING id INTO l3;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (cs, 4, 'L4', 'l4', 'anyone') RETURNING id INTO l4;
  INSERT INTO lesson_versions (lesson_id, document, source) SELECT x, doc, 'editor' FROM unnest(ARRAY[l1,l2,l3,l4]) x;
  UPDATE lessons l SET published_version_id = v.id FROM lesson_versions v WHERE v.lesson_id = l.id AND l.course_id = cs;
  INSERT INTO teacher_student_links (teacher_id, student_id, source) VALUES (tl, a, 'join_link');

  PERFORM pg_temp.check_eq('seed: 4 sends', pg_temp.send(a, l1, s1) || pg_temp.send(a, l2, s_ws)
    || pg_temp.send(a, l3, s_long) || pg_temp.send(a, l4, s_hide), 'ok:trueok:trueok:trueok:true');

  -- The copy keeps the explanation.
  PERFORM pg_temp.check_eq('copy: finish x4',
    pg_temp.finish(s1, pg_temp.res('Past simple, not present perfect.')) || pg_temp.finish(s_ws, pg_temp.res('   '))
    || pg_temp.finish(s_long, pg_temp.res(repeat('x', 700))) || pg_temp.finish(s_hide, pg_temp.res('Hide me.')),
    'truetruetruetrue');
  PERFORM pg_temp.check_eq('copy: the fix carries its explanation', pg_temp.fix_expl(s1), 'Past simple, not present perfect.');
  PERFORM pg_temp.check_eq('copy: a blank explanation is stored as NULL, the fix row still copied', pg_temp.fix_expl(s_ws), '<null>');
  PERFORM pg_temp.check_eq('copy: a 700-char explanation is cut to 600',
    (SELECT char_length(explanation)::text FROM notebook_entries WHERE submission_id = s_long AND kind = 'fix'), '600');
  PERFORM pg_temp.check_eq('copy: the same take writes no said row (141)',
    (SELECT count(*)::text FROM notebook_entries WHERE submission_id = s1 AND kind = 'said'), '0');

  -- Readers: the learner and the linked teacher see it; an unlinked teacher sees nothing.
  PERFORM pg_temp.check_eq('learner: my_notebook carries the explanation',
    pg_temp.as_user(a, format($q$ SELECT x->>'explanation' FROM jsonb_array_elements(public.my_notebook()->'entries') x
                                  WHERE x->>'kind' = 'fix' AND x->>'lesson_title' = 'L1' $q$)),
    'Past simple, not present perfect.');
  PERFORM pg_temp.check_eq('linked teacher: linked_student_notebook carries the explanation [positive control]',
    pg_temp.as_user(tl, format($q$ SELECT x->>'explanation' FROM jsonb_array_elements(public.linked_student_notebook(%L)->'entries') x
                                   WHERE x->>'kind' = 'fix' AND x->>'lesson_title' = 'L1' $q$, a)),
    'Past simple, not present perfect.');
  PERFORM pg_temp.check_eq('unlinked teacher, same course and seat: no entries at all',
    pg_temp.as_user(tx, format($q$ SELECT jsonb_array_length(public.linked_student_notebook(%L)->'entries')::text $q$, a)), '0');
  PERFORM pg_temp.check_eq('the learner cannot write the column (no UPDATE grant)',
    pg_temp.as_user(a, format($q$ UPDATE public.notebook_entries SET explanation = 'mine' WHERE submission_id = %L RETURNING 'in' $q$, s_ws)),
    'ERR:42501');

  -- Shape check: an explanation only on a fix, 1 to 600 characters. Each denial beside its control.
  PERFORM pg_temp.check_eq('shape: said + explanation refused / said without accepted',
    pg_temp.try(format($q$ INSERT INTO notebook_entries (user_id, kind, submission_id, phrase, quote, exact, explanation) VALUES (%L, 'said', %L, 'x', 'x', true, 'why') $q$, a, s1))
    || ' / ' ||
    pg_temp.try(format($q$ INSERT INTO notebook_entries (user_id, kind, submission_id, phrase, quote, exact) VALUES (%L, 'said', %L, 'x', 'x', true) $q$, a, s1)),
    'ERR:23514 / ok');
  PERFORM pg_temp.check_eq('shape: own + explanation refused / own without accepted',
    pg_temp.try(format($q$ INSERT INTO notebook_entries (user_id, kind, phrase, explanation) VALUES (%L, 'own', 'x', 'why') $q$, a))
    || ' / ' ||
    pg_temp.try(format($q$ INSERT INTO notebook_entries (user_id, kind, phrase) VALUES (%L, 'own', 'x') $q$, a)),
    'ERR:23514 / ok');
  PERFORM pg_temp.check_eq('shape: fix + 601 chars refused / 600 accepted',
    pg_temp.try(format($q$ INSERT INTO notebook_entries (user_id, kind, submission_id, quote, correction, explanation) VALUES (%L, 'fix', %L, 'x', 'y', repeat('e', 601)) $q$, a, s1))
    || ' / ' ||
    pg_temp.try(format($q$ INSERT INTO notebook_entries (user_id, kind, submission_id, quote, correction, explanation) VALUES (%L, 'fix', %L, 'x', 'y', repeat('e', 600)) $q$, a, s1)),
    'ERR:23514 / ok');
  PERFORM pg_temp.check_eq('shape: fix + empty refused / fix + NULL accepted',
    pg_temp.try(format($q$ INSERT INTO notebook_entries (user_id, kind, submission_id, quote, correction, explanation) VALUES (%L, 'fix', %L, 'x', 'y', '') $q$, a, s1))
    || ' / ' ||
    pg_temp.try(format($q$ INSERT INTO notebook_entries (user_id, kind, submission_id, quote, correction) VALUES (%L, 'fix', %L, 'x', 'y') $q$, a, s1)),
    'ERR:23514 / ok');

  -- Hiding the analysis removes its fix, explanation included (privacy-policy.md, "Voice recordings").
  PERFORM pg_temp.check_eq('hide: before, the fix and its explanation exist [positive control]', pg_temp.fix_expl(s_hide), 'Hide me.');
  PERFORM pg_temp.check_eq('hide: the editor hides it',
    pg_temp.as_user(tl, format($q$ SELECT public.hide_voice_analysis(%L)->>'ok' $q$, s_hide)), 'true');
  PERFORM pg_temp.check_eq('hide: after, no row of that take keeps the text',
    (SELECT count(*)::text FROM notebook_entries WHERE submission_id = s_hide) || '/' ||
    (SELECT count(*)::text FROM notebook_entries WHERE explanation = 'Hide me.'), '0/0');

  PERFORM pg_temp.check_eq('_notebook_copy: still no client role',
    has_function_privilege('authenticated', 'public._notebook_copy(uuid)', 'EXECUTE')::text || '/' ||
    has_function_privilege('anon', 'public._notebook_copy(uuid)', 'EXECUTE')::text, 'false/false');

  RAISE NOTICE '0300 PASS: 123 full protocol (% asserted cells)', (SELECT t.n FROM pg_temp.tally t);
END;
$$;

ROLLBACK;
