-- ============================================================
-- supabase/verify/136_vocabulary.sql
--
-- Full protocol for migration 136 (VOC-002, docs/decisions/0332). NOT a migration: run as
-- postgres, after 136 is applied. Seeds its own data and ROLLS BACK. A failed assertion aborts
-- with "PASS-136 FAIL: ...". Every denial is paired with a positive control proving the cell
-- succeeds for the caller who should.
--
-- The two marked blocks below are read by lib/vocabulary/phrase.test.ts as well (0332 section 3,
-- "Parity, proved once"): edit a case here and both implementations are held to it.
-- ============================================================
BEGIN;

CREATE TEMP TABLE tally (cells INTEGER NOT NULL);
INSERT INTO tally VALUES (0);

CREATE TEMP TABLE phrase_cases (phrase TEXT, want TEXT);
INSERT INTO phrase_cases (phrase, want) VALUES
-- vocab phrase cases: begin
  ('get rid of', NULL),
  ('I''d rather not', NULL),
  ('well-known', NULL),
  ('break the ice', NULL),
  ('I would rather not do that', 'too_many_words'),
  ('unquestionably indistinguishable outcomes', 'too_long'),
  ('избавиться от', NULL),
  ('well — known', NULL),
  ('—', 'empty'),
  ('', 'empty'),
  ('   ', 'empty'),
  ('« » … ?!', 'empty'),
  ('&', 'empty'),
  ('one two three four five', NULL),
  ('one two three four five six', 'too_many_words'),
  ('one - two - three - four - five', NULL),
  -- 40 characters, then 41
  ('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', NULL),
  ('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'too_long'),
  -- 41 characters and 21 words: the length is checked first
  ('a b c d e f g h i j k l m n o p q r s t u', 'too_long'),
  ('  get rid of  ', NULL),
  (U&'get\0009rid', NULL),
  (U&'a\00A0b\00A0c\00A0d\00A0e\00A0f', 'too_many_words'),
  -- an en space does not split words
  (U&'a\2002b\2002c\2002d\2002e\2002f', NULL),
  ('C++', NULL),
  ('2 + 2', NULL),
  (U&'I\2019m', NULL),
  (U&'\+01F600', NULL)
-- vocab phrase cases: end
;

CREATE TEMP TABLE context_cases (raw TEXT, want TEXT);
INSERT INTO context_cases (raw, want) VALUES
-- vocab context cases: begin
  (U&'  The  cat\0009sat.  ', 'The cat sat.'),
  (U&'a\00A0\3000b', 'a b'),
  (U&'\FEFFa\2028b\200A', 'a b'),
  (U&'a\200Bb', U&'a\200Bb'),
  ('one', 'one')
-- vocab context cases: end
;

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

-- An RPC's JSON as the user; an exception becomes {ok:false, error:'ERR:<sqlstate>'}.
CREATE FUNCTION pg_temp.j(p_user UUID, p_sql TEXT)
RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE t TEXT := pg_temp.run_as(p_user, p_sql);
BEGIN
  IF t LIKE 'ERR:%' THEN RETURN jsonb_build_object('ok', false, 'error', t); END IF;
  RETURN t::jsonb;
END;
$$;

CREATE FUNCTION pg_temp.res(p JSONB)
RETURNS TEXT LANGUAGE sql AS $$ SELECT CASE WHEN p->>'ok' = 'true' THEN 'ok' ELSE p->>'error' END $$;

CREATE FUNCTION pg_temp.add(p_user UUID, p_phrase TEXT, p_context TEXT, p_course UUID, p_lesson UUID, p_note TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE sql AS $$
  SELECT pg_temp.j(p_user, format('SELECT public.vocab_add(%L, %L, %L::uuid, %L::uuid, %L)::text',
                                  p_phrase, p_context, p_course, p_lesson, p_note))
$$;

CREATE FUNCTION pg_temp.edit(p_user UUID, p_word UUID, p_phrase TEXT, p_translation TEXT, p_note TEXT)
RETURNS JSONB LANGUAGE sql AS $$
  SELECT pg_temp.j(p_user, format('SELECT public.vocab_edit(%L::uuid, %L, %L, %L)::text', p_word, p_phrase, p_translation, p_note))
$$;

CREATE FUNCTION pg_temp.box(p_user UUID, p_word UUID, p_box INTEGER)
RETURNS JSONB LANGUAGE sql AS $$
  SELECT pg_temp.j(p_user, format('SELECT public.vocab_set_box(%L::uuid, %L::smallint)::text', p_word, p_box))
$$;

CREATE FUNCTION pg_temp.vocab(p_user UUID, p_args TEXT)
RETURNS JSONB LANGUAGE sql AS $$
  SELECT pg_temp.j(p_user, format('SELECT public.my_vocabulary(%s)::text', p_args))
$$;

CREATE FUNCTION pg_temp.check_eq(p_label TEXT, p_got TEXT, p_want TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  RAISE NOTICE '% -> got % (want %)', p_label, p_got, p_want;
  UPDATE pg_temp.tally SET cells = cells + 1;
  IF p_got IS DISTINCT FROM p_want THEN
    RAISE EXCEPTION 'PASS-136 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

DO $$
DECLARE
  a   UUID := gen_random_uuid();  -- a learner, linked to teacher t
  b   UUID := gen_random_uuid();  -- another learner
  t   UUID := gen_random_uuid();  -- a teacher: editor of crs, linked to a
  c   UUID := gen_random_uuid();  -- the learner at the 1,000-word cap
  p   UUID := gen_random_uuid();  -- the paging learner
  i   UUID := gen_random_uuid();  -- the import learner
  crs UUID; crs2 UUID; l1 UUID; l3 UUID; l4 UUID; m1 UUID;
  sa UUID := gen_random_uuid(); sb UUID := gen_random_uuid();
  fa UUID; fb UUID;
  w UUID; w2 UUID; v_id UUID;
  r JSONB; r2 JSONB; v_t TEXT; v_n INTEGER;
  e1 UUID; e2 UUID; e3 UUID; e4 UUID; e5 UUID; e6 UUID; e7 UUID;
  imp JSONB; imp2 JSONB;
  doc JSONB := '[{"id":"t1","kind":"theory","type":"paragraph"}]';
  long_phrase TEXT := 'This is a long own note phrase with far more than five words in it';
BEGIN
  INSERT INTO auth.users (id, aud, role, email)
  SELECT u, 'authenticated', 'authenticated', 'v136-' || tag || '-' || u || '@verify.test'
  FROM (VALUES (a,'a'),(b,'b'),(t,'t'),(c,'c'),(p,'p'),(i,'i')) x(u, tag);

  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url, listed)
  VALUES ('v136-a', 'Course A', 'A2', 'published', 'self_paced', 's', 'c', true) RETURNING id INTO crs;
  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url, listed)
  VALUES ('v136-b', 'Course B', 'B1', 'published', 'self_paced', 's', 'c', true) RETURNING id INTO crs2;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (crs, 1, 'L1', 'l1', 'anyone') RETURNING id INTO l1;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (crs, 3, 'L3', 'l3', 'anyone') RETURNING id INTO l3;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (crs, 4, 'L4', 'l4', 'entitled') RETURNING id INTO l4;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (crs2, 1, 'M1', 'm1', 'anyone') RETURNING id INTO m1;
  INSERT INTO lesson_versions (lesson_id, document, source) SELECT x, doc, 'editor' FROM unnest(ARRAY[l1, l3, l4, m1]) x;
  -- l3 stays a draft: its version is never published.
  UPDATE lessons l SET published_version_id = v.id FROM lesson_versions v
   WHERE v.lesson_id = l.id AND l.id = ANY (ARRAY[l1, l4, m1]);
  INSERT INTO course_editors (course_id, user_id, granted_by) VALUES (crs, t, t);
  INSERT INTO teacher_student_links (teacher_id, student_id, source) VALUES (t, a, 'join_link');

  -- A fix for a and one for b, each from its own take.
  INSERT INTO voice_submissions (id, user_id, course_id, lesson_id, block_id, lesson_version_id, content_type, object_name)
  SELECT s, u, crs, l1, 'v1', (SELECT published_version_id FROM lessons WHERE id = l1), 'audio/webm', 'v136/' || s
  FROM (VALUES (sa, a), (sb, b)) x(s, u);
  INSERT INTO notebook_entries (user_id, kind, submission_id, course_id, lesson_id, course_title, lesson_title, quote, correction)
  VALUES (a, 'fix', sa, crs, l1, 'Course A', 'L1', 'I go there yesterday', 'I went there yesterday to break the ice')
  RETURNING id INTO fa;
  INSERT INTO notebook_entries (user_id, kind, submission_id, course_id, lesson_id, course_title, lesson_title, quote, correction)
  VALUES (b, 'fix', sb, crs, l1, 'Course A', 'L1', 'He go', 'He went home')
  RETURNING id INTO fb;

  -- The shared cache: one sentence of l1 for "break the ice", and rows that must NOT be read by
  -- a typed word or a fix.
  INSERT INTO vocab_translations (phrase_key, lesson_id, sentence_hash, translation, model) VALUES
    ('break the ice', l1, _vocab_sentence_hash('We had to break the ice.'), 'растопить лёд', 'm'),
    ('get rid of',    l1, _vocab_sentence_hash('We must get rid of it.'),   'избавиться от', 'm'),
    ('went there',    l1, _vocab_sentence_hash('I went there yesterday to break the ice'), 'пошёл туда', 'm');

  PERFORM pg_temp.check_eq('seed: users/courses/published lessons/fixes/cache rows/words for these users',
    (SELECT count(*) FROM auth.users WHERE email LIKE 'v136-%@verify.test')::text || '/' ||
    (SELECT count(*) FROM courses WHERE slug LIKE 'v136-%')::text || '/' ||
    (SELECT count(*) FROM lessons WHERE course_id IN (crs, crs2) AND published_version_id IS NOT NULL)::text || '/' ||
    (SELECT count(*) FROM notebook_entries WHERE id IN (fa, fb))::text || '/' ||
    (SELECT count(*) FROM vocab_translations WHERE lesson_id = l1)::text || '/' ||
    (SELECT count(*) FROM vocab_words WHERE user_id IN (a, b, t, c, p, i))::text, '6/2/3/2/3/0');

  -- ── 0. Grants ───────────────────────────────────────────────────────────
  FOR v_t IN SELECT unnest(ARRAY['vocab_words', 'vocab_ai_claims', 'vocab_translations', 'vocab_audio']) LOOP
    PERFORM pg_temp.check_eq(v_t || ': RLS on; no table privilege for PUBLIC or anon',
      (SELECT relrowsecurity::text FROM pg_class WHERE oid = ('public.' || v_t)::regclass) || '/' ||
      (SELECT count(*) FROM information_schema.role_table_grants
        WHERE table_schema = 'public' AND table_name = v_t AND grantee IN ('anon', 'PUBLIC'))::text, 'true/0');
  END LOOP;
  PERFORM pg_temp.check_eq('authenticated: SELECT on vocab_words [positive control], nothing else on the four tables',
    (SELECT string_agg(table_name || ':' || privilege_type, ',' ORDER BY table_name, privilege_type)
       FROM information_schema.role_table_grants
      WHERE table_schema = 'public' AND grantee = 'authenticated'
        AND table_name IN ('vocab_words', 'vocab_ai_claims', 'vocab_translations', 'vocab_audio')), 'vocab_words:SELECT');
  PERFORM pg_temp.check_eq('functions authenticated may execute',
    (SELECT string_agg(proname, ',' ORDER BY proname) FROM pg_proc
      WHERE pronamespace = 'public'::regnamespace AND proname ~ '^(_?vocab|my_vocabulary)'
        AND has_function_privilege('authenticated', oid, 'EXECUTE')),
    '_vocab_word_json,my_vocabulary,vocab_add,vocab_add_from_fix,vocab_delete,vocab_edit,vocab_set_box');
  PERFORM pg_temp.check_eq('functions anon may execute',
    (SELECT COALESCE(string_agg(proname, ','), 'none') FROM pg_proc
      WHERE pronamespace = 'public'::regnamespace AND proname ~ '^(_?vocab|my_vocabulary)'
        AND has_function_privilege('anon', oid, 'EXECUTE')), 'none');
  PERFORM pg_temp.check_eq('the import: service_role yes [positive control], authenticated no',
    has_function_privilege('service_role', '_vocab_import_own_notes()', 'EXECUTE')::text || '/' ||
    has_function_privilege('authenticated', '_vocab_import_own_notes()', 'EXECUTE')::text, 'true/false');
  PERFORM pg_temp.check_eq('a learner inserts a word directly',
    pg_temp.run_as(a, format('INSERT INTO public.vocab_words (user_id, phrase, origin) VALUES (%L, ''x'', ''typed'') RETURNING id::text', a)), 'ERR:42501');
  PERFORM pg_temp.check_eq('a learner calls the import', pg_temp.run_as(a, 'SELECT public._vocab_import_own_notes()::text'), 'ERR:42501');
  PERFORM pg_temp.check_eq('a learner reads the cache', pg_temp.run_as(a, 'SELECT count(*)::text FROM public.vocab_translations'), 'ERR:42501');

  -- ── 1. The word rule and the sentence (the marked blocks) ──────────────
  PERFORM pg_temp.check_eq('phrase cases: rows in the block', (SELECT count(*) FROM pg_temp.phrase_cases)::text, '27');
  PERFORM pg_temp.check_eq('phrase cases: vocab_phrase_error disagrees on',
    (SELECT COALESCE(string_agg(quote_literal(phrase), ', '), 'none') FROM pg_temp.phrase_cases
      WHERE vocab_phrase_error(phrase) IS DISTINCT FROM want), 'none');
  PERFORM pg_temp.check_eq('context cases: rows in the block', (SELECT count(*) FROM pg_temp.context_cases)::text, '5');
  PERFORM pg_temp.check_eq('context cases: _vocab_space disagrees on',
    (SELECT COALESCE(string_agg(quote_literal(raw), ', '), 'none') FROM pg_temp.context_cases
      WHERE _vocab_space(raw) IS DISTINCT FROM want), 'none');
  PERFORM pg_temp.check_eq('the sentence hash is taken after the normalisation',
    (_vocab_sentence_hash(U&'  We had\00A0to  break the ice. ') = encode(sha256(convert_to('We had to break the ice.', 'UTF8')), 'hex'))::text, 'true');
  PERFORM pg_temp.check_eq('a long phrase written directly without being an import',
    pg_temp.try(format('INSERT INTO vocab_words (user_id, phrase, origin) VALUES (%L, %L, ''typed'') RETURNING id::text', b, long_phrase)), 'ERR:23514');
  PERFORM pg_temp.check_eq('a lesson_text word without a sentence, written directly',
    pg_temp.try(format('INSERT INTO vocab_words (user_id, phrase, origin) VALUES (%L, ''x'', ''lesson_text'') RETURNING id::text', b)), 'ERR:23514');

  -- ── 2. vocab_add ────────────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('anon adds: refused at the grant', pg_temp.res(pg_temp.add(NULL, 'get rid of', NULL, NULL, NULL)), 'ERR:42501');
  PERFORM pg_temp.check_eq('a session whose user has no profile', pg_temp.res(pg_temp.add(gen_random_uuid(), 'get rid of', NULL, NULL, NULL)), 'not_allowed');
  PERFORM set_config('request.jwt.claims', '{}', true);
  PERFORM pg_temp.check_eq('a call with no user id at all', (SELECT public.vocab_add('x', NULL, NULL, NULL)->>'error'), 'unauthenticated');
  PERFORM pg_temp.check_eq('41 characters', pg_temp.res(pg_temp.add(a, repeat('a', 41), NULL, NULL, NULL)), 'too_long');
  PERFORM pg_temp.check_eq('...40 characters [positive control]', pg_temp.res(pg_temp.add(a, repeat('a', 40), NULL, NULL, NULL)), 'ok');
  PERFORM pg_temp.check_eq('6 words', pg_temp.res(pg_temp.add(a, 'one two three four five six', NULL, NULL, NULL)), 'too_many_words');
  PERFORM pg_temp.check_eq('only punctuation', pg_temp.res(pg_temp.add(a, ' — ', NULL, NULL, NULL)), 'empty');
  PERFORM pg_temp.check_eq('a 501-character note', pg_temp.res(pg_temp.add(a, 'note test', NULL, NULL, NULL, repeat('n', 501))), 'note_too_long');
  PERFORM pg_temp.check_eq('...a 500-character note [positive control]', pg_temp.res(pg_temp.add(a, 'note test', NULL, NULL, NULL, repeat('n', 500))), 'ok');
  PERFORM pg_temp.check_eq('a 401-character sentence', pg_temp.res(pg_temp.add(a, 'ice', 'ice ' || repeat('x', 397), crs, l1)), 'context_too_long');
  PERFORM pg_temp.check_eq('a draft lesson', pg_temp.res(pg_temp.add(a, 'draft word', NULL, NULL, l3)), 'not_readable');
  PERFORM pg_temp.check_eq('a paid lesson a cannot open', pg_temp.res(pg_temp.add(a, 'paid word', NULL, NULL, l4)), 'not_readable');
  PERFORM pg_temp.check_eq('an unknown lesson', pg_temp.res(pg_temp.add(a, 'lost word', NULL, NULL, gen_random_uuid())), 'not_readable');
  PERFORM pg_temp.check_eq('a lesson with another course''s id', pg_temp.res(pg_temp.add(a, 'mixed word', NULL, crs2, l1)), 'not_readable');
  PERFORM pg_temp.check_eq('a course with no lesson', pg_temp.res(pg_temp.add(a, 'mixed word', NULL, crs, NULL)), 'not_readable');
  PERFORM pg_temp.check_eq('a phrase not in its sentence', pg_temp.res(pg_temp.add(a, 'melt the snow', 'We had to break the ice.', crs, l1)), 'phrase_not_in_context');
  PERFORM pg_temp.check_eq('nothing written by the refusals: a has the two positive controls only',
    (SELECT count(*) FROM vocab_words WHERE user_id = a)::text, '2');

  r := pg_temp.add(a, 'break the ice', '  We had to   break the ice. ', crs, l1);
  w := (r->'word'->>'id')::uuid;
  PERFORM pg_temp.check_eq('highlighted in a lesson sentence: lesson_text, the cache''s translation, the stored sentence, the titles',
    pg_temp.res(r) || '/' || (r->>'existing') || '/' || (r->'word'->>'origin') || '/' || (r->'word'->>'translation') || '/' ||
    (r->'word'->>'translation_source') || '/' || (r->'word'->>'context') || '/' || (r->'word'->>'course_title') || '/' ||
    (r->'word'->>'lesson_title') || '/' || (r->>'needs_translation') || '/' || (r->>'needs_audio'),
    'ok/false/lesson_text/растопить лёд/ai/We had to break the ice./Course A/L1/false/true');
  r := pg_temp.add(a, 'Break the Ice', 'We had to break the ice.', crs, l1);
  PERFORM pg_temp.check_eq('the same phrase_key again: the existing word, not a duplicate',
    pg_temp.res(r) || '/' || (r->>'existing') || '/' || ((r->'word'->>'id')::uuid = w)::text || '/' ||
    (SELECT count(*) FROM vocab_words WHERE user_id = a AND phrase_key = 'break the ice')::text, 'ok/true/true/1');

  r := pg_temp.add(a, 'get rid of', NULL, NULL, l1);
  PERFORM pg_temp.check_eq('typed in a lesson: typed, and the cache is not read (it has a row for this phrase and lesson)',
    pg_temp.res(r) || '/' || (r->'word'->>'origin') || '/' || COALESCE(r->'word'->>'translation', 'null') || '/' ||
    (r->'word'->>'course_title') || '/' || (r->>'needs_translation'), 'ok/typed/null/Course A/true');
  r := pg_temp.add(a, U&'I\2019d rather not', 'some sentence', NULL, NULL);
  PERFORM pg_temp.check_eq('typed with no lesson: no course, the sentence dropped',
    pg_temp.res(r) || '/' || (r->'word'->>'origin') || '/' || COALESCE(r->'word'->>'course_id', 'null') || '/' ||
    COALESCE(r->'word'->>'context', 'null'), 'ok/typed/null/null');
  r := pg_temp.add(a, 'I''d rather not', NULL, NULL, NULL);
  PERFORM pg_temp.check_eq('...the straight apostrophe is the same phrase_key', pg_temp.res(r) || '/' || (r->>'existing'), 'ok/true');

  r := pg_temp.add(b, 'break the ice', 'Time to break the ice now.', crs, l1);
  PERFORM pg_temp.check_eq('b, the same phrase in another sentence: no cache hit',
    pg_temp.res(r) || '/' || (r->'word'->>'origin') || '/' || COALESCE(r->'word'->>'translation', 'null'), 'ok/lesson_text/null');
  r := pg_temp.add(t, 'break the ice', U&'We had\00A0to break the ice.', crs, l1);
  PERFORM pg_temp.check_eq('t, the cached sentence spaced differently: the hit [positive control]',
    pg_temp.res(r) || '/' || COALESCE(r->'word'->>'translation', 'null'), 'ok/растопить лёд');

  -- ── 3. vocab_add_from_fix ───────────────────────────────────────────────
  r := pg_temp.j(a, format('SELECT public.vocab_add_from_fix(%L, ''went there'')::text', fa));
  PERFORM pg_temp.check_eq('a phrase from a''s fix: origin fix, the correction as context, the cache not read (it has a row)',
    pg_temp.res(r) || '/' || (r->'word'->>'origin') || '/' || (r->'word'->>'context') || '/' ||
    COALESCE(r->'word'->>'translation', 'null') || '/' || (r->'word'->>'lesson_title'),
    'ok/fix/I went there yesterday to break the ice/null/L1');
  PERFORM pg_temp.check_eq('a phrase not in the correction',
    pg_temp.res(pg_temp.j(a, format('SELECT public.vocab_add_from_fix(%L, ''flew'')::text', fa))), 'phrase_not_in_fix');
  PERFORM pg_temp.check_eq('a phrase outside the rule',
    pg_temp.res(pg_temp.j(a, format('SELECT public.vocab_add_from_fix(%L, ''I went there yesterday to break'')::text', fa))), 'too_many_words');
  PERFORM pg_temp.check_eq('a, from b''s fix',
    pg_temp.res(pg_temp.j(a, format('SELECT public.vocab_add_from_fix(%L, ''went home'')::text', fb))), 'not_found');
  PERFORM pg_temp.check_eq('...b, from their own fix [positive control]',
    pg_temp.res(pg_temp.j(b, format('SELECT public.vocab_add_from_fix(%L, ''went home'')::text', fb))), 'ok');

  -- ── 4. Who reads and writes ─────────────────────────────────────────────
  v_n := (SELECT count(*) FROM vocab_words WHERE user_id = a);
  PERFORM pg_temp.check_eq('a has 6 words (2 controls, break the ice, get rid of, I''d rather not, went there)', v_n::text, '6');
  PERFORM pg_temp.check_eq('a reads their own words', pg_temp.run_as(a, 'SELECT count(*)::text FROM public.vocab_words'), '6');
  PERFORM pg_temp.check_eq('b reads their own two, none of a''s',
    pg_temp.run_as(b, format('SELECT count(*)::text || ''/'' || count(*) FILTER (WHERE user_id = %L)::text FROM public.vocab_words', a)), '2/0');
  PERFORM pg_temp.check_eq('t, a''s linked teacher and the course''s editor, reads none of a''s',
    pg_temp.run_as(t, format('SELECT count(*) FILTER (WHERE user_id = %L)::text FROM public.vocab_words', a)), '0');
  PERFORM pg_temp.check_eq('anon reads the table', pg_temp.run_as(NULL, 'SELECT count(*)::text FROM public.vocab_words'), 'ERR:42501');
  PERFORM pg_temp.check_eq('my_vocabulary: a 6, b 2, t 1',
    (pg_temp.vocab(a, '')->>'total') || '/' || (pg_temp.vocab(b, '')->>'total') || '/' || (pg_temp.vocab(t, '')->>'total'), '6/2/1');
  PERFORM pg_temp.check_eq('anon calls my_vocabulary', pg_temp.res(pg_temp.vocab(NULL, '')), 'ERR:42501');
  PERFORM pg_temp.check_eq('b edits, boxes and deletes a''s word',
    pg_temp.res(pg_temp.edit(b, w, 'x', NULL, NULL)) || '/' || pg_temp.res(pg_temp.box(b, w, 1)) || '/' ||
    pg_temp.res(pg_temp.j(b, format('SELECT public.vocab_delete(%L)::text', w))), 'not_found/not_found/not_found');
  PERFORM pg_temp.check_eq('t edits a''s word', pg_temp.res(pg_temp.edit(t, w, 'x', NULL, NULL)), 'not_found');
  PERFORM pg_temp.check_eq('anon deletes a''s word', pg_temp.res(pg_temp.j(NULL, format('SELECT public.vocab_delete(%L)::text', w))), 'ERR:42501');
  PERFORM pg_temp.check_eq('...a''s word is unchanged',
    (SELECT phrase || '/' || box::text FROM vocab_words WHERE id = w), 'break the ice/0');

  -- ── 5. vocab_set_box, vocab_edit, vocab_delete ──────────────────────────
  -- Each RPC runs into r first: within one expression a scalar subquery may be evaluated before it.
  r := pg_temp.box(a, w, 3);
  PERFORM pg_temp.check_eq('a boxes their word 3 [positive control]', pg_temp.res(r) || '/' ||
    (SELECT box::text || '/' || (box_changed_at = now())::text FROM vocab_words WHERE id = w), 'ok/3/true');
  UPDATE vocab_words SET box_changed_at = '2000-01-01' WHERE id = w;
  r := pg_temp.box(a, w, 3);
  PERFORM pg_temp.check_eq('...3 again: box_changed_at does not move', pg_temp.res(r) || '/' ||
    (SELECT box_changed_at::date::text FROM vocab_words WHERE id = w), 'ok/2000-01-01');
  PERFORM pg_temp.check_eq('box 6, box -1, box NULL',
    pg_temp.res(pg_temp.box(a, w, 6)) || '/' || pg_temp.res(pg_temp.box(a, w, -1)) || '/' || pg_temp.res(pg_temp.box(a, w, NULL)), 'bad_box/bad_box/bad_box');

  r := pg_temp.edit(a, w, 'break the ice', NULL, 'my note');
  PERFORM pg_temp.check_eq('edit, translation NULL: kept with its source; the note set; the box kept',
    pg_temp.res(r) || '/' || (r->'word'->>'translation') || '/' || (r->'word'->>'translation_source') || '/' ||
    (r->'word'->>'note') || '/' || (r->'word'->>'box'), 'ok/растопить лёд/ai/my note/3');
  r := pg_temp.edit(a, w, 'break the ice', 'растопить лёд', 'my note');
  PERFORM pg_temp.check_eq('edit, the stored text sent back: keeps its source', (r->'word'->>'translation_source'), 'ai');
  r := pg_temp.edit(a, w, 'break the ice', 'сломать лёд', 'my note');
  PERFORM pg_temp.check_eq('edit, other text: the learner''s', (r->'word'->>'translation') || '/' || (r->'word'->>'translation_source'), 'сломать лёд/learner');
  PERFORM pg_temp.check_eq('edit, 101 characters of translation', pg_temp.res(pg_temp.edit(a, w, 'break the ice', repeat('т', 101), NULL)), 'translation_too_long');
  r := pg_temp.edit(a, w, 'break the ice', '', NULL);
  PERFORM pg_temp.check_eq('edit, '''': the translation cleared, the note cleared',
    COALESCE(r->'word'->>'translation', 'null') || '/' || COALESCE(r->'word'->>'translation_source', 'null') || '/' ||
    COALESCE(r->'word'->>'note', 'null') || '/' || (r->>'needs_translation'), 'null/null/null/true');
  r := pg_temp.edit(a, w, 'break the ice', 'моё', NULL);
  UPDATE vocab_words SET box_changed_at = '2000-01-01', audio_key = 'clip/1' WHERE id = w;
  r := pg_temp.edit(a, w, 'the ice', NULL, NULL);
  PERFORM pg_temp.check_eq('a new phrase still in the sentence: box 0, clip cleared, the learner''s translation kept, still lesson_text',
    pg_temp.res(r) || '/' || (r->'word'->>'box') || '/' || COALESCE(r->'word'->>'audio_key', 'null') || '/' ||
    (r->'word'->>'translation') || '/' || (r->'word'->>'origin') || '/' ||
    (SELECT (box_changed_at = now())::text FROM vocab_words WHERE id = w), 'ok/0/null/моё/lesson_text/true');
  UPDATE vocab_words SET translation = 'лёд', translation_source = 'ai', box = 2 WHERE id = w;
  r := pg_temp.edit(a, w, 'melt the snow', 'лёд', NULL);
  PERFORM pg_temp.check_eq('a new phrase not in the sentence: the ai translation cleared even when sent back, typed',
    pg_temp.res(r) || '/' || COALESCE(r->'word'->>'translation', 'null') || '/' || (r->'word'->>'origin') || '/' || (r->'word'->>'box'),
    'ok/null/typed/0');
  PERFORM pg_temp.check_eq('edit to a phrase a already has', pg_temp.res(pg_temp.edit(a, w, 'Get rid of', NULL, NULL)), 'duplicate');
  PERFORM pg_temp.check_eq('edit to 41 characters', pg_temp.res(pg_temp.edit(a, w, repeat('b', 41), NULL, NULL)), 'too_long');
  PERFORM pg_temp.check_eq('edit with a 501-character note', pg_temp.res(pg_temp.edit(a, w, 'melt the snow', NULL, repeat('n', 501))), 'note_too_long');
  PERFORM pg_temp.check_eq('edit an unknown word', pg_temp.res(pg_temp.edit(a, gen_random_uuid(), 'x', NULL, NULL)), 'not_found');

  SELECT id INTO w2 FROM vocab_words WHERE user_id = a AND phrase_key = repeat('a', 40);
  PERFORM pg_temp.check_eq('a deletes a word [positive control]', pg_temp.res(pg_temp.j(a, format('SELECT public.vocab_delete(%L)::text', w2))), 'ok');
  PERFORM pg_temp.check_eq('...and again', pg_temp.res(pg_temp.j(a, format('SELECT public.vocab_delete(%L)::text', w2))), 'not_found');

  -- ── 6. my_vocabulary: paging, the filters, the chips ────────────────────
  INSERT INTO vocab_words (user_id, phrase, origin, translation, translation_source, course_id, course_title, created_at, source_entry_id) VALUES
    (p, 'one',       'typed',  'один', 'learner', crs,  'Course A', now() - interval '5 minutes', NULL),
    (p, 'two',       'typed',  'два',  'learner', crs,  'Course A', now() - interval '4 minutes', NULL),
    (p, 'three',     'typed',  NULL,   NULL,      crs2, 'Course B', now() - interval '3 minutes', NULL),
    (p, long_phrase, 'import', NULL,   NULL,      crs2, 'Course B', now() - interval '2 minutes', gen_random_uuid()),
    (p, 'five',      'typed',  'пять', 'learner', crs,  'Course A', now() - interval '1 minute',  NULL);
  r := pg_temp.vocab(p, 'p_limit => 2');
  PERFORM pg_temp.check_eq('page 1 of 2: five, the long note (not in the rule); total; the chips',
    (SELECT string_agg(x->>'phrase' || ':' || (x->>'fits_rule'), ',') FROM jsonb_array_elements(r->'words') x) || ' | ' ||
    (r->>'total') || ' | ' || (r->'courses')::text,
    'five:true,' || long_phrase || ':false | 5 | [{"count": 3, "title": "Course A", "course_id": "' || crs || '"}, {"count": 2, "title": "Course B", "course_id": "' || crs2 || '"}]');
  r2 := pg_temp.vocab(p, format('p_limit => 2, p_before_created => %L, p_before_id => %L', r->'next'->>'created_at', r->'next'->>'id'));
  PERFORM pg_temp.check_eq('page 2: three, two; a next; no chips',
    (SELECT string_agg(x->>'phrase', ',') FROM jsonb_array_elements(r2->'words') x) || '/' ||
    (r2->'next' IS NOT NULL AND r2->'next' <> 'null'::jsonb)::text || '/' || (r2 ? 'courses')::text, 'three,two/true/false');
  r := pg_temp.vocab(p, format('p_limit => 2, p_before_created => %L, p_before_id => %L', r2->'next'->>'created_at', r2->'next'->>'id'));
  PERFORM pg_temp.check_eq('page 3: one, and no next',
    (SELECT string_agg(x->>'phrase', ',') FROM jsonb_array_elements(r->'words') x) || '/' || (r->'next')::text, 'one/null');
  r := pg_temp.vocab(p, format('p_course => ARRAY[%L]::uuid[]', crs2));
  PERFORM pg_temp.check_eq('one course', (r->>'total') || '/' || jsonb_array_length(r->'words')::text, '2/2');
  r := pg_temp.vocab(p, 'p_quiz => true');
  PERFORM pg_temp.check_eq('the Quiz filter: in the rule and translated; the chips counted under it',
    (SELECT string_agg(x->>'phrase', ',') FROM jsonb_array_elements(r->'words') x) || ' | ' || (r->'courses')::text,
    'five,two,one | [{"count": 3, "title": "Course A", "course_id": "' || crs || '"}]');
  PERFORM pg_temp.check_eq('p_limit 0 is clamped to 1, 5000 to 1000',
    jsonb_array_length(pg_temp.vocab(p, 'p_limit => 0')->'words')::text || '/' ||
    jsonb_array_length(pg_temp.vocab(p, 'p_limit => 5000')->'words')::text, '1/5');
  PERFORM pg_temp.check_eq('p reads none of a''s words through it', pg_temp.vocab(p, 'p_limit => 1000')->>'total', '5');

  -- ── 7. The cap: 1,000 words ─────────────────────────────────────────────
  INSERT INTO vocab_words (user_id, phrase, origin) SELECT c, 'word ' || g, 'typed' FROM generate_series(1, 999) g;
  PERFORM pg_temp.check_eq('c at 999', (SELECT count(*) FROM vocab_words WHERE user_id = c)::text, '999');
  PERFORM pg_temp.check_eq('c''s 1,000th word [positive control]', pg_temp.res(pg_temp.add(c, 'last one', NULL, NULL, NULL)), 'ok');
  PERFORM pg_temp.check_eq('c''s 1,001st word', pg_temp.res(pg_temp.add(c, 'one more', NULL, NULL, NULL)), 'ERR:PT429');
  PERFORM pg_temp.check_eq('...at the cap, a phrase c has is still answered with the word',
    pg_temp.res(pg_temp.add(c, 'Word 7', NULL, NULL, NULL)) || '/' || (SELECT count(*) FROM vocab_words WHERE user_id = c)::text, 'ok/1000');

  -- ── 8. The import of own notes ──────────────────────────────────────────
  INSERT INTO notebook_entries (user_id, kind, phrase, note, course_id, lesson_id, course_title, lesson_title, created_at)
  VALUES (i, 'own', 'take off', 'взлететь', crs, l1, 'Course A', 'L1', now() - interval '3 days') RETURNING id INTO e1;
  INSERT INTO notebook_entries (user_id, kind, phrase, created_at)
  VALUES (i, 'own', long_phrase, now() - interval '2 days') RETURNING id INTO e2;
  INSERT INTO notebook_entries (user_id, kind, phrase, note, created_at)
  VALUES (i, 'own', 'Take off', 'later note', now() - interval '1 day') RETURNING id INTO e3;
  INSERT INTO notebook_entries (user_id, kind, phrase, note) VALUES (a, 'own', 'get rid of', 'избавиться') RETURNING id INTO e4;
  INSERT INTO notebook_entries (user_id, kind, phrase) VALUES (a, 'own', U&'I\2019d rather not') RETURNING id INTO e5;
  INSERT INTO notebook_entries (user_id, kind, phrase, note) VALUES (a, 'own', 'note test', 'other note') RETURNING id INTO e6;
  INSERT INTO notebook_entries (user_id, kind, phrase) VALUES (c, 'own', 'over the cap') RETURNING id INTO e7;
  PERFORM pg_temp.check_eq('seed: 7 own notes for these users',
    (SELECT count(*) FROM notebook_entries WHERE kind = 'own' AND user_id IN (a, c, i))::text, '7');

  imp := _vocab_import_own_notes();
  RAISE NOTICE 'first run: %', imp;
  PERFORM pg_temp.check_eq('first run: the counts add up (own_notes = every outcome; words and own rows move by them)',
    ((imp->>'own_notes')::int = (imp->>'already_imported')::int + (imp->>'imported_in_rule')::int + (imp->>'imported_long')::int
       + (imp->>'merged_note')::int + (imp->>'skipped_duplicate')::int + (imp->>'skipped_cap')::int)::text || '/' ||
    ((imp->>'words_after')::int - (imp->>'words_before')::int = (imp->>'imported_in_rule')::int + (imp->>'imported_long')::int)::text || '/' ||
    ((imp->>'own_before')::int - (imp->>'own_after')::int = (imp->>'own_deleted')::int)::text || '/' ||
    ((imp->>'own_deleted')::int = (imp->>'imported_in_rule')::int + (imp->>'imported_long')::int + (imp->>'merged_note')::int)::text,
    'true/true/true/true');
  PERFORM pg_temp.check_eq('first run: at least this protocol''s rows in each outcome (in rule, long, merged, duplicate, cap)',
    ((imp->>'imported_in_rule')::int >= 1)::text || '/' || ((imp->>'imported_long')::int >= 1)::text || '/' ||
    ((imp->>'merged_note')::int >= 1)::text || '/' || ((imp->>'skipped_duplicate')::int >= 3)::text || '/' ||
    ((imp->>'skipped_cap')::int >= 1)::text, 'true/true/true/true/true');
  PERFORM pg_temp.check_eq('take off: an import word with its note, no sentence, no translation, the note''s date, its origin',
    (SELECT origin || '/' || note || '/' || COALESCE(context, 'null') || '/' || COALESCE(translation, 'null') || '/' ||
            (created_at = now() - interval '3 days')::text || '/' || (source_entry_id = e1)::text || '/' || course_title
       FROM vocab_words WHERE user_id = i AND phrase_key = 'take off'),
    'import/взлететь/null/null/true/true/Course A');
  PERFORM pg_temp.check_eq('the long note: arrived, marked not in the rule',
    (SELECT fits_rule::text || '/' || origin FROM vocab_words WHERE source_entry_id = e2), 'false/import');
  PERFORM pg_temp.check_eq('a''s get rid of: the note merged onto the word that had none',
    (SELECT note FROM vocab_words WHERE user_id = a AND phrase_key = 'get rid of'), 'избавиться');
  PERFORM pg_temp.check_eq('a''s note test: the word''s own note is never overwritten',
    (SELECT note FROM vocab_words WHERE user_id = a AND phrase_key = 'note test'), repeat('n', 500));
  PERFORM pg_temp.check_eq('own rows left: copied and merged gone (e1 e2 e4), skipped kept (e3 e5 e6 e7)',
    (SELECT string_agg(s.tag, ',' ORDER BY s.tag) FROM (
       SELECT CASE id WHEN e1 THEN 'e1' WHEN e2 THEN 'e2' WHEN e3 THEN 'e3' WHEN e4 THEN 'e4'
                      WHEN e5 THEN 'e5' WHEN e6 THEN 'e6' WHEN e7 THEN 'e7' END AS tag
       FROM notebook_entries WHERE id IN (e1, e2, e3, e4, e5, e6, e7)) s), 'e3,e5,e6,e7');
  PERFORM pg_temp.check_eq('c is still at 1,000', (SELECT count(*) FROM vocab_words WHERE user_id = c)::text, '1000');
  PERFORM pg_temp.check_eq('i has 2 words, none sent to a provider (no translation, no clip)',
    (SELECT count(*)::text || '/' || count(*) FILTER (WHERE translation IS NULL AND audio_key IS NULL)::text FROM vocab_words WHERE user_id = i), '2/2');

  imp2 := _vocab_import_own_notes();
  RAISE NOTICE 'second run: %', imp2;
  PERFORM pg_temp.check_eq('second run copies 0, merges 0, deletes 0; the skipped are skipped again',
    (imp2->>'imported_in_rule') || '/' || (imp2->>'imported_long') || '/' || (imp2->>'merged_note') || '/' ||
    (imp2->>'own_deleted') || '/' || ((imp2->>'skipped_duplicate') = (imp->>'skipped_duplicate'))::text || '/' ||
    ((imp2->>'skipped_cap') = (imp->>'skipped_cap'))::text || '/' || ((imp2->>'words_after') = (imp2->>'words_before'))::text,
    '0/0/0/0/true/true/true');

  -- An imported long note: its note can be edited with the phrase unchanged; shortening brings it in.
  SELECT id INTO v_id FROM vocab_words WHERE source_entry_id = e2;
  PERFORM pg_temp.check_eq('i edits the long note''s note, phrase unchanged [positive control]',
    pg_temp.res(pg_temp.edit(i, v_id, long_phrase, NULL, 'a note')), 'ok');
  PERFORM pg_temp.check_eq('...to another long phrase', pg_temp.res(pg_temp.edit(i, v_id, long_phrase || ' too', NULL, NULL)), 'too_long');
  r := pg_temp.edit(i, v_id, 'long note', NULL, 'a note');
  PERFORM pg_temp.check_eq('...shortened into the rule: in it, still an import',
    pg_temp.res(r) || '/' || (r->'word'->>'fits_rule') || '/' || (r->'word'->>'origin') || '/' || (r->>'needs_translation'), 'ok/true/import/true');

  -- ── 9. Account deletion ─────────────────────────────────────────────────
  INSERT INTO vocab_ai_claims (user_id, kind) VALUES (a, 'translation'), (a, 'speech'), (b, 'translation');
  PERFORM pg_temp.check_eq('before: a words/claims, b words/claims',
    (SELECT count(*) FROM vocab_words WHERE user_id = a)::text || '/' || (SELECT count(*) FROM vocab_ai_claims WHERE user_id = a)::text || ' ' ||
    (SELECT count(*) FROM vocab_words WHERE user_id = b)::text || '/' || (SELECT count(*) FROM vocab_ai_claims WHERE user_id = b)::text, '5/2 2/1');
  PERFORM pg_temp.check_eq('delete_my_account by a', pg_temp.run_as(a, 'SELECT public.delete_my_account()->>''ok'''), 'true');
  PERFORM pg_temp.check_eq('...a''s words and claims are gone, b''s stay',
    (SELECT count(*) FROM vocab_words WHERE user_id = a)::text || '/' || (SELECT count(*) FROM vocab_ai_claims WHERE user_id = a)::text || ' ' ||
    (SELECT count(*) FROM vocab_words WHERE user_id = b)::text || '/' || (SELECT count(*) FROM vocab_ai_claims WHERE user_id = b)::text, '0/0 2/1');
  PERFORM pg_temp.check_eq('...a cannot add again', pg_temp.res(pg_temp.add(a, 'get rid of', NULL, NULL, NULL)), 'not_allowed');
  PERFORM pg_temp.check_eq('...b still can [positive control]', pg_temp.res(pg_temp.add(b, 'get rid of', NULL, NULL, NULL)), 'ok');

  RAISE NOTICE 'PASS-136 PASS: 136 full protocol, % cells', (SELECT cells FROM pg_temp.tally);
END;
$$;

ROLLBACK;
