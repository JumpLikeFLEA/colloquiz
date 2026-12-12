-- ============================================================
-- supabase/verify/129_writing_checks.sql
--
-- Full protocol for migration 129 (docs/decisions/0313, WRITE-007). NOT a
-- migration: run as postgres, after 129 is applied. Seeds its own data and
-- ROLLS BACK. A failed assertion aborts with "PASS-129 FAIL: ...". Every
-- denial is paired with a positive control proving the cell succeeds for the
-- caller who should.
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

-- Runs p_sql as postgres; its single text value, or 'ERR:<sqlstate>'.
CREATE FUNCTION pg_temp.try(p_sql TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE v TEXT;
BEGIN
  EXECUTE p_sql INTO v;
  RETURN v;
EXCEPTION WHEN OTHERS THEN
  RETURN 'ERR:' || SQLSTATE;
END;
$$;

-- request_writing_check as the user: 'ok' | the error code | 'ERR:<sqlstate>'.
CREATE FUNCTION pg_temp.req(p_user UUID, p_lesson UUID, p_block TEXT, p_body TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE t TEXT := pg_temp.run_as(p_user,
  format('SELECT public.request_writing_check(%L, %L, %L)::text', p_lesson, p_block, p_body)); v JSONB;
BEGIN
  IF t LIKE 'ERR:%' THEN RETURN t; END IF;
  v := t::jsonb;
  RETURN CASE WHEN v->>'ok' = 'true' THEN 'ok' ELSE v->>'error' END;
END;
$$;

CREATE FUNCTION pg_temp.check_eq(p_label TEXT, p_got TEXT, p_want TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  RAISE NOTICE '% -> got % (want %)', p_label, p_got, p_want;
  UPDATE pg_temp.tally SET cells = cells + 1;
  IF p_got IS DISTINCT FROM p_want THEN
    RAISE EXCEPTION 'PASS-129 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

-- A lesson with two writing tasks (w1, w2) and a voice task (v1); published
-- unless p_publish is false. Returns {lesson, version}.
CREATE FUNCTION pg_temp.lesson(p_course UUID, p_ord INTEGER, p_level TEXT, p_publish BOOLEAN)
RETURNS UUID[] LANGUAGE plpgsql AS $$
DECLARE l UUID; v UUID;
BEGIN
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level)
  VALUES (p_course, p_ord, 'L' || p_ord, 'l' || p_ord, p_level) RETURNING id INTO l;
  INSERT INTO lesson_versions (lesson_id, document, source)
  VALUES (l, '[{"id":"t1","kind":"theory","type":"paragraph"},
              {"id":"w1","kind":"task","type":"writing","prompt":[{"text":"Write"}],"sendToTeacher":false},
              {"id":"w2","kind":"task","type":"writing","prompt":[{"text":"Write"}],"sendToTeacher":true},
              {"id":"v1","kind":"task","type":"voice"}]'::jsonb, 'editor')
  RETURNING id INTO v;
  IF p_publish THEN
    UPDATE lessons SET published_version_id = v WHERE id = l;
  END IF;
  RETURN ARRAY[l, v];
END;
$$;

DO $$
DECLARE
  a  UUID := gen_random_uuid();  -- a learner
  b  UUID := gen_random_uuid();  -- another learner, who bought the course
  c  UUID := gen_random_uuid();  -- the daily-cap learner
  d  UUID := gen_random_uuid();  -- a deleted account
  crs UUID; free UUID[]; paid UUID[]; draft UUID[];
  j JSONB; v_first UUID; v_id UUID; i INTEGER;
BEGIN
  INSERT INTO auth.users (id, aud, role, email)
  SELECT u, 'authenticated', 'authenticated', tag || '-' || u || '@verify.test'
  FROM (VALUES (a,'a'),(b,'b'),(c,'c'),(d,'d')) x(u, tag);

  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url, listed)
  VALUES ('v129', 'Writing', 'A2', 'published', 'self_paced', 's', 'c', true) RETURNING id INTO crs;
  free  := pg_temp.lesson(crs, 1, 'anyone', true);
  paid  := pg_temp.lesson(crs, 2, 'entitled', true);
  draft := pg_temp.lesson(crs, 3, 'anyone', false);
  INSERT INTO course_entitlements (user_id, course_id, source, source_ref) VALUES (b, crs, 'purchase', 'p129');

  PERFORM pg_temp.check_eq('seed: 2 published lessons, 1 entitlement, 0 checks for these users',
    (SELECT count(*) FROM lessons WHERE course_id = crs AND published_version_id IS NOT NULL)::text
    || '/' || (SELECT count(*) FROM course_entitlements WHERE course_id = crs)::text
    || '/' || (SELECT count(*) FROM writing_checks WHERE user_id IN (a, b, c, d))::text, '2/1/0');

  -- ── 0. Grants ───────────────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('RLS is on', (SELECT relrowsecurity::text FROM pg_class WHERE oid = 'writing_checks'::regclass), 'true');
  PERFORM pg_temp.check_eq('no table-level privilege for anon, authenticated or PUBLIC',
    (SELECT count(*)::text FROM information_schema.role_table_grants
      WHERE table_schema = 'public' AND table_name = 'writing_checks' AND grantee IN ('anon', 'authenticated', 'PUBLIC')), '0');
  PERFORM pg_temp.check_eq('authenticated column privileges: SELECT only, never usage/failure/lease_until',
    (SELECT string_agg(DISTINCT privilege_type, ',') || ':' ||
            bool_or(column_name IN ('usage', 'failure', 'lease_until'))::text
       FROM information_schema.column_privileges
      WHERE table_schema = 'public' AND table_name = 'writing_checks' AND grantee = 'authenticated'), 'SELECT:false');
  PERFORM pg_temp.check_eq('anon holds no column privilege',
    (SELECT count(*)::text FROM information_schema.column_privileges
      WHERE table_schema = 'public' AND table_name = 'writing_checks' AND grantee = 'anon'), '0');
  PERFORM pg_temp.check_eq('functions authenticated may execute', (SELECT string_agg(proname, ',' ORDER BY proname) FROM pg_proc
      WHERE pronamespace = 'public'::regnamespace AND proname ~ '^(writing_check|writing_ai|request_writing_check)'
        AND has_function_privilege('authenticated', oid, 'EXECUTE')), 'request_writing_check');
  PERFORM pg_temp.check_eq('functions anon may execute', (SELECT COALESCE(string_agg(proname, ','), 'none') FROM pg_proc
      WHERE pronamespace = 'public'::regnamespace AND proname ~ '^(writing_check|writing_ai|request_writing_check)'
        AND has_function_privilege('anon', oid, 'EXECUTE')), 'none');
  PERFORM pg_temp.check_eq('functions service_role may execute', (SELECT string_agg(proname, ',' ORDER BY proname) FROM pg_proc
      WHERE pronamespace = 'public'::regnamespace AND proname ~ '^writing_check_(claim|finish|fail)$'
        AND has_function_privilege('service_role', oid, 'EXECUTE')), 'writing_check_claim,writing_check_fail,writing_check_finish');
  PERFORM pg_temp.check_eq('a learner inserts a check directly',
    pg_temp.run_as(a, format('INSERT INTO public.writing_checks (user_id, course_id, lesson_id, block_id, lesson_version_id, body)
       VALUES (%L, %L, %L, ''w1'', %L, ''x'') RETURNING id::text', a, crs, free[1], free[2])), 'ERR:42501');
  PERFORM pg_temp.check_eq('a learner calls the claim', pg_temp.run_as(a, format('SELECT public.writing_check_claim(%L)::text', gen_random_uuid())), 'ERR:42501');
  PERFORM pg_temp.check_eq('a learner calls finish', pg_temp.run_as(a, format('SELECT public.writing_check_finish(%L, ''{}'', ''v'', ''m'', ''{}'')::text', gen_random_uuid())), 'ERR:42501');

  -- ── 1. Who may request, and what ────────────────────────────────────────
  PERFORM pg_temp.check_eq('anon requests: refused at the grant', pg_temp.req(NULL, free[1], 'w1', 'Hello'), 'ERR:42501');
  PERFORM pg_temp.check_eq('a session whose user has no profile', pg_temp.req(gen_random_uuid(), free[1], 'w1', 'Hello'), 'not_allowed');
  PERFORM set_config('request.jwt.claims', '{}', true);
  PERFORM pg_temp.check_eq('a call with no user id at all', (SELECT public.request_writing_check(free[1], 'w1', 'Hello')->>'error'), 'unauthenticated');
  PERFORM pg_temp.check_eq('an unknown lesson', pg_temp.req(a, gen_random_uuid(), 'w1', 'Hello'), 'not_found');
  PERFORM pg_temp.check_eq('an unpublished lesson with a writing block in its draft', pg_temp.req(a, draft[1], 'w1', 'Hello'), 'not_found');
  PERFORM pg_temp.check_eq('a voice block', pg_temp.req(a, free[1], 'v1', 'Hello'), 'not_a_writing_block');
  PERFORM pg_temp.check_eq('a block id that is not in the version', pg_temp.req(a, free[1], 'nope', 'Hello'), 'not_a_writing_block');
  PERFORM pg_temp.check_eq('a blank body', pg_temp.req(a, free[1], 'w1', E'  \n '), 'invalid_body');
  PERFORM pg_temp.check_eq('a NULL body', pg_temp.req(a, free[1], 'w1', NULL), 'invalid_body');
  PERFORM pg_temp.check_eq('4001 characters', pg_temp.req(a, free[1], 'w1', repeat('a', 4001)), 'invalid_body');
  PERFORM pg_temp.check_eq('a paid lesson a cannot open', pg_temp.req(a, paid[1], 'w1', 'Hello'), 'lesson_not_open');
  PERFORM pg_temp.check_eq('...b, who bought it, can', pg_temp.req(b, paid[1], 'w1', 'Hello'), 'ok');
  PERFORM pg_temp.check_eq('nothing was written by the refusals',
    (SELECT count(*)::text FROM writing_checks WHERE user_id = a), '0');
  PERFORM pg_temp.check_eq('a, practice task w1', pg_temp.req(a, free[1], 'w1', 'I work as an engineer.'), 'ok');
  PERFORM pg_temp.check_eq('a, ticked task w2, at 4000 characters', pg_temp.req(a, free[1], 'w2', repeat('a', 4000)), 'ok');
  SELECT id INTO v_first FROM writing_checks WHERE user_id = a AND block_id = 'w1';
  PERFORM pg_temp.check_eq('the row keeps the text, the published version and the course',
    (SELECT body || '/' || (lesson_version_id = free[2])::text || '/' || (course_id = crs)::text || '/' || status
       FROM writing_checks WHERE id = v_first), 'I work as an engineer./true/true/pending');

  -- ── 2. One check per task ───────────────────────────────────────────────
  j := pg_temp.run_as(a, format('SELECT public.request_writing_check(%L, ''w1'', ''Again'')::text', free[1]))::jsonb;
  PERFORM pg_temp.check_eq('a checks w1 again: already_checked, with the first check''s id',
    (j->>'error') || '/' || ((j->>'check_id')::uuid = v_first)::text, 'already_checked/true');
  PERFORM pg_temp.check_eq('...b checks the same task: not blocked by a', pg_temp.req(b, free[1], 'w1', 'Hello'), 'ok');
  PERFORM pg_temp.check_eq('the unique index refuses a second live row even written directly',
    pg_temp.try(format('INSERT INTO writing_checks (user_id, course_id, lesson_id, block_id, lesson_version_id, body)
       VALUES (%L, %L, %L, ''w1'', %L, ''x'') RETURNING id::text', a, crs, free[1], free[2])), 'ERR:23505');

  -- ── 3. Reading ──────────────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('a reads their own two checks', pg_temp.run_as(a, 'SELECT count(*)::text FROM public.writing_checks'), '2');
  PERFORM pg_temp.check_eq('b reads their own two, none of a''s',
    pg_temp.run_as(b, format('SELECT count(*)::text || ''/'' || count(*) FILTER (WHERE user_id = %L)::text FROM public.writing_checks', a)), '2/0');
  PERFORM pg_temp.check_eq('anon reads the table', pg_temp.run_as(NULL, 'SELECT count(*)::text FROM public.writing_checks'), 'ERR:42501');
  PERFORM pg_temp.check_eq('a reads the body column', pg_temp.run_as(a, format('SELECT body FROM public.writing_checks WHERE id = %L', v_first)), 'I work as an engineer.');
  PERFORM pg_temp.check_eq('a reads the usage column', pg_temp.run_as(a, 'SELECT count(usage)::text FROM public.writing_checks'), 'ERR:42501');
  PERFORM pg_temp.check_eq('a reads the failure column', pg_temp.run_as(a, 'SELECT count(failure)::text FROM public.writing_checks'), 'ERR:42501');

  -- ── 4. Pipeline: claim, finish, fail ────────────────────────────────────
  j := writing_check_claim(v_first);
  PERFORM pg_temp.check_eq('the first claim takes it and hands over the text and ids',
    (j->>'claimed') || '/' || (j->>'body') || '/' || (j->>'block_id') || '/' || ((j->>'lesson_version_id')::uuid = free[2])::text,
    'true/I work as an engineer./w1/true');
  PERFORM pg_temp.check_eq('...a second claim while the lease runs does not',
    (writing_check_claim(v_first))::text, '{"status": "analysing", "claimed": false}');
  UPDATE writing_checks SET lease_until = now() - interval '1 second' WHERE id = v_first;
  PERFORM pg_temp.check_eq('...an expired lease can be claimed again', writing_check_claim(v_first)->>'claimed', 'true');
  PERFORM pg_temp.check_eq('finish', writing_check_finish(v_first, '{"v":1}', 'check-v1', 'm', '{"inputTokens":1}')::text, 'true');
  PERFORM pg_temp.check_eq('...the row is done with its result',
    (SELECT status || '/' || result::text || '/' || prompt_version || '/' || (lease_until IS NULL)::text || '/' || (finished_at IS NOT NULL)::text
       FROM writing_checks WHERE id = v_first), 'done/{"v": 1}/check-v1/true/true');
  PERFORM pg_temp.check_eq('a late finish writes nothing', writing_check_finish(v_first, '{"v":2}', 'x', 'x', '{}')::text, 'false');
  PERFORM pg_temp.check_eq('a late fail writes nothing', writing_check_fail(v_first, 'late')::text, 'false');
  PERFORM pg_temp.check_eq('...the row is still done', (SELECT status FROM writing_checks WHERE id = v_first), 'done');
  PERFORM pg_temp.check_eq('a done row cannot be claimed', writing_check_claim(v_first)->>'claimed', 'false');
  PERFORM pg_temp.check_eq('an unknown id', writing_check_claim(gen_random_uuid())->>'status', 'missing');

  -- A failed check frees the slot: a retry is allowed.
  SELECT id INTO v_id FROM writing_checks WHERE user_id = a AND block_id = 'w2';
  PERFORM pg_temp.check_eq('a, w2 again while pending', pg_temp.req(a, free[1], 'w2', 'Retry'), 'already_checked');
  -- Two statements: the read must see the row the fail wrote.
  PERFORM pg_temp.check_eq('fail w2', writing_check_fail(v_id, repeat('x', 300))::text, 'true');
  PERFORM pg_temp.check_eq('...failed, the reason cut to 200 characters',
    (SELECT status || ':' || char_length(failure) FROM writing_checks WHERE id = v_id), 'failed:200');
  PERFORM pg_temp.check_eq('...a, w2 again after the failure', pg_temp.req(a, free[1], 'w2', 'Retry'), 'ok');
  PERFORM pg_temp.check_eq('...the failed row stays beside the new one',
    (SELECT string_agg(status, ',' ORDER BY created_at, status) FROM writing_checks WHERE user_id = a AND block_id = 'w2'), 'failed,pending');

  -- ── 5. Daily cap ────────────────────────────────────────────────────────
  FOR i IN 1..10 LOOP
    INSERT INTO writing_checks (user_id, course_id, lesson_id, block_id, lesson_version_id, body, created_at)
    VALUES (c, crs, free[1], 'x' || i, free[2], 'seed', now() - make_interval(mins => 60 * i));
  END LOOP;
  j := pg_temp.run_as(c, format('SELECT public.request_writing_check(%L, ''w1'', ''Hello'')::text', free[1]))::jsonb;
  PERFORM pg_temp.check_eq('c, with 10 checks in 24 hours: daily_cap with when a place frees',
    (j->>'error') || '/' || ((j->>'retry_at')::timestamptz BETWEEN now() + interval '13 hours 59 minutes' AND now() + interval '14 hours 1 minute')::text,
    'daily_cap/true');
  UPDATE writing_checks SET status = 'failed' WHERE user_id = c AND block_id = 'x1';
  PERFORM pg_temp.check_eq('...a failed check does not count', pg_temp.req(c, free[1], 'w1', 'Hello'), 'ok');
  PERFORM pg_temp.check_eq('...the cap is back', pg_temp.req(c, free[1], 'w2', 'Hello'), 'daily_cap');
  UPDATE writing_checks SET created_at = now() - interval '25 hours' WHERE user_id = c AND block_id = 'x10';
  PERFORM pg_temp.check_eq('...a check older than 24 hours does not count', pg_temp.req(c, free[1], 'w2', 'Hello'), 'ok');

  -- ── 6. Allowance ────────────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('allowance: a signed-in profile', writing_ai_allowance(d)::text, 'true');
  PERFORM pg_temp.check_eq('allowance: no user', writing_ai_allowance(NULL)::text, 'false');
  UPDATE profiles SET deleted_at = now() WHERE id = d;
  PERFORM pg_temp.check_eq('a deleted account with a live session', pg_temp.req(d, free[1], 'w1', 'Hello'), 'not_allowed');

  -- ── 7. The usage ledger ─────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('the ledger takes writing_analysis',
    pg_temp.try('INSERT INTO provider_usage_events (provider, feature, model, outcome) VALUES (''anthropic'', ''writing_analysis'', ''m'', ''ok'') RETURNING feature'),
    'writing_analysis');
  PERFORM pg_temp.check_eq('...and still the two old features',
    pg_temp.try('INSERT INTO provider_usage_events (provider, feature, model, outcome) VALUES (''anthropic'', ''voice_analysis'', ''m'', ''ok'') RETURNING feature') || '/' ||
    pg_temp.try('INSERT INTO provider_usage_events (provider, feature, model, outcome) VALUES (''anthropic'', ''course_import'', ''m'', ''ok'') RETURNING feature'),
    'voice_analysis/course_import');
  PERFORM pg_temp.check_eq('...but not an unknown one',
    pg_temp.try('INSERT INTO provider_usage_events (provider, feature, model, outcome) VALUES (''anthropic'', ''bogus'', ''m'', ''ok'') RETURNING feature'),
    'ERR:23514');

  -- ── 8. Account deletion ─────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('before: a 3 rows, b 2', (SELECT count(*) FROM writing_checks WHERE user_id = a)::text || '/' ||
    (SELECT count(*) FROM writing_checks WHERE user_id = b)::text, '3/2');
  PERFORM pg_temp.check_eq('delete_my_account by a', pg_temp.run_as(a, 'SELECT public.delete_my_account()->>''ok'''), 'true');
  PERFORM pg_temp.check_eq('...a''s checks are gone, b''s stay', (SELECT count(*) FROM writing_checks WHERE user_id = a)::text || '/' ||
    (SELECT count(*) FROM writing_checks WHERE user_id = b)::text, '0/2');
  PERFORM pg_temp.check_eq('...and a cannot check again', pg_temp.req(a, free[1], 'w1', 'Hello'), 'not_allowed');

  RAISE NOTICE 'PASS-129 PASS: 129 full protocol, % cells', (SELECT cells FROM pg_temp.tally);
END;
$$;

ROLLBACK;
