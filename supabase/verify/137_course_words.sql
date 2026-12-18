-- ============================================================
-- supabase/verify/137_course_words.sql — CNT-022 (#422)
--
-- Full protocol for migration 137. NOT a migration: run after 137 is applied, as postgres. Seeds
-- its own data and ROLLS BACK. A failed assertion aborts with "PASS-137 FAIL: ...". Every denial
-- has a positive control beside it.
--
-- The "course word cases" block is the parity list: this script asserts each element against
-- replace_course_words, and lib/courseWords/words.test.ts reads the same block and asserts
-- courseWordError (the 136 "parity, proved once" pattern).
-- ============================================================
BEGIN;

CREATE TEMP TABLE tally (cells INTEGER NOT NULL);
INSERT INTO tally VALUES (0);

-- One list element (JSON) and the error replace_course_words returns for it alone (NULL = ok).
CREATE TEMP TABLE word_cases (element TEXT, want TEXT);
INSERT INTO word_cases (element, want) VALUES
-- course word cases: begin
  ('{"phrase":"break the ice","translation":"растопить лёд"}', NULL),
  ('{"phrase":"  get rid of  ","translation":"  избавиться от  ","note":"  phrasal verb  "}', NULL),
  ('{"phrase":"run","translation":"бежать","note":"   "}', NULL),
  ('{"phrase":"run","translation":"бежать","note":null}', NULL),
  ('{"phrase":"I would rather not do that","translation":"x"}', 'too_many_words'),
  ('{"phrase":"unquestionably indistinguishable outcomes","translation":"x"}', 'too_long'),
  ('{"phrase":"—","translation":"x"}', 'empty'),
  ('{"phrase":"   ","translation":"x"}', 'empty'),
  ('{"phrase":"run","translation":""}', 'translation_empty'),
  ('{"phrase":"run","translation":"   "}', 'translation_empty'),
  ('{"phrase":"run","translation":"аааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааа"}', NULL),
  ('{"phrase":"run","translation":"ааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааааа"}', 'translation_too_long'),
  ('{"phrase":"run","translation":"x","note":"nnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnn"}', NULL),
  ('{"phrase":"run","translation":"x","note":"nnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnn"}', 'note_too_long'),
  ('{"phrase":"run"}', 'invalid_shape'),
  ('{"translation":"x"}', 'invalid_shape'),
  ('{"phrase":3,"translation":"x"}', 'invalid_shape'),
  ('{"phrase":"run","translation":"x","note":5}', 'invalid_shape'),
  ('{"phrase":"run","translation":"x","extra":"y"}', 'invalid_shape'),
  ('"run"', 'invalid_shape')
-- course word cases: end
;

-- Runs p_sql as p_role (sub = p_user when given); its single text value, or 'ERR:<sqlstate>'.
CREATE FUNCTION pg_temp.as_role(p_role TEXT, p_user UUID, p_sql TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE v TEXT;
BEGIN
  PERFORM set_config('request.jwt.claims', jsonb_strip_nulls(jsonb_build_object('sub', p_user, 'role', p_role))::text, true);
  PERFORM set_config('role', p_role, true);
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
    RAISE EXCEPTION 'PASS-137 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

-- replace_course_words as service_role; its JSON, or {error:'ERR:<sqlstate>'}.
CREATE FUNCTION pg_temp.put(p_course UUID, p_json TEXT, p_prune BOOLEAN DEFAULT false, p_dry BOOLEAN DEFAULT false)
RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE t TEXT := pg_temp.as_role('service_role', NULL,
  format('SELECT public.replace_course_words(%L::uuid, %L::jsonb, %L, %L)::text', p_course, p_json, p_prune, p_dry));
BEGIN
  IF t LIKE 'ERR:%' THEN RETURN jsonb_build_object('ok', false, 'error', t); END IF;
  RETURN t::jsonb;
END;
$$;

-- ok, or error[:position].
CREATE FUNCTION pg_temp.res(p JSONB)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT CASE WHEN p->>'ok' = 'true' THEN 'ok' ELSE (p->>'error') || COALESCE(':' || (p->>'position'), '') END
$$;

-- The counts as "a/u/n/e/m/r/t" (added, updated, unchanged, skipped_edited, missing_from_file,
-- removed, total).
CREATE FUNCTION pg_temp.counts(p JSONB)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT concat_ws('/', p->>'added', p->>'updated', p->>'unchanged', p->>'skipped_edited',
                   p->>'missing_from_file', p->>'removed', p->>'total')
$$;

-- A course's list as "phrase=translation[note]|..." by phrase_key, read as postgres.
CREATE FUNCTION pg_temp.rows(p_course UUID)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT COALESCE(string_agg(phrase || '=' || translation || '[' || COALESCE(note, '') || ']', '|' ORDER BY phrase_key), '')
  FROM course_words WHERE course_id = p_course
$$;

CREATE FUNCTION pg_temp.lookup(p_key TEXT, p_course UUID, p_lesson UUID, p_hash TEXT)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT COALESCE((SELECT translation || '/' || source FROM _vocab_lookup(p_key, p_course, p_lesson, p_hash)), 'none')
$$;

-- vocab_add as a learner; the stored word's "translation/source", or the error.
CREATE FUNCTION pg_temp.add(p_user UUID, p_phrase TEXT, p_context TEXT, p_course UUID, p_lesson UUID)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE t TEXT := pg_temp.as_role('authenticated', p_user,
  format('SELECT public.vocab_add(%L, %L, %L::uuid, %L::uuid)::text', p_phrase, p_context, p_course, p_lesson));
  r JSONB;
BEGIN
  IF t LIKE 'ERR:%' THEN RETURN t; END IF;
  r := t::jsonb;
  IF r->>'ok' <> 'true' THEN RETURN r->>'error'; END IF;
  RETURN COALESCE(r->'word'->>'translation', '-') || '/' || COALESCE(r->'word'->>'translation_source', '-');
END;
$$;

DO $$
DECLARE
  a   UUID := gen_random_uuid();  -- a learner
  t   UUID := gen_random_uuid();  -- a teacher, editor of crs
  crs UUID; crs2 UUID; scratch UUID; l1 UUID; m1 UUID;
  r JSONB; c RECORD;
  doc JSONB := '[{"id":"t1","kind":"theory","type":"paragraph"}]';
  three TEXT := '[{"phrase":"break the ice","translation":"растопить лёд"},'
                 '{"phrase":"get rid of","translation":"избавиться","note":"phrasal verb"},'
                 '{"phrase":"run","translation":"бежать"}]';
BEGIN
  INSERT INTO auth.users (id, aud, role, email)
  SELECT u, 'authenticated', 'authenticated', 'v137-' || tag || '-' || u || '@verify.test'
  FROM (VALUES (a, 'a'), (t, 't')) x(u, tag);

  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url, listed)
  VALUES ('v137-a', 'Course A', 'A2', 'published', 'self_paced', 's', 'c', true) RETURNING id INTO crs;
  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url, listed)
  VALUES ('v137-b', 'Course B', 'B1', 'published', 'self_paced', 's', 'c', true) RETURNING id INTO crs2;
  INSERT INTO courses (slug, title, level, status) VALUES ('v137-scratch', 'Scratch', 'A2', 'draft') RETURNING id INTO scratch;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (crs, 1, 'L1', 'l1', 'anyone') RETURNING id INTO l1;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (crs2, 1, 'M1', 'm1', 'anyone') RETURNING id INTO m1;
  INSERT INTO lesson_versions (lesson_id, document, source) SELECT x, doc, 'editor' FROM unnest(ARRAY[l1, m1]) x;
  UPDATE lessons l SET published_version_id = v.id FROM lesson_versions v WHERE v.lesson_id = l.id AND l.id IN (l1, m1);
  INSERT INTO course_editors (course_id, user_id, granted_by) VALUES (crs, t, t);

  PERFORM pg_temp.check_eq('seed: users/courses/published lessons/profiles/words in these courses',
    (SELECT count(*) FROM auth.users WHERE email LIKE 'v137-%@verify.test')::text || '/' ||
    (SELECT count(*) FROM courses WHERE slug LIKE 'v137-%')::text || '/' ||
    (SELECT count(*) FROM lessons WHERE id IN (l1, m1) AND published_version_id IS NOT NULL)::text || '/' ||
    (SELECT count(*) FROM profiles WHERE id IN (a, t))::text || '/' ||
    (SELECT count(*) FROM course_words WHERE course_id IN (crs, crs2, scratch))::text, '2/3/2/2/0');

  -- ── 1. Writes: service role only ──────────────────────────────────────
  PERFORM pg_temp.check_eq('service_role: replace_course_words writes 3 [positive control]',
    pg_temp.counts(pg_temp.put(crs, three)), '3/0/0/0/0/0/3');
  PERFORM pg_temp.check_eq('service_role: reads the table [positive control]',
    pg_temp.as_role('service_role', NULL, format('SELECT count(*)::text FROM public.course_words WHERE course_id = %L', crs)), '3');
  PERFORM pg_temp.check_eq('service_role: inserts directly [positive control]',
    pg_temp.as_role('service_role', NULL, format('INSERT INTO public.course_words (course_id, phrase, translation) VALUES (%L, ''sr row'', ''x'') RETURNING 1::text', scratch)), '1');
  DELETE FROM course_words WHERE course_id = scratch;

  PERFORM pg_temp.check_eq('anon: SELECT denied',
    pg_temp.as_role('anon', NULL, format('SELECT count(*)::text FROM public.course_words WHERE course_id = %L', crs)), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner: SELECT denied',
    pg_temp.as_role('authenticated', a, format('SELECT count(*)::text FROM public.course_words WHERE course_id = %L', crs)), 'ERR:42501');
  PERFORM pg_temp.check_eq('teacher who edits the course: SELECT denied (Studio reads come with AUTH-031)',
    pg_temp.as_role('authenticated', t, format('SELECT count(*)::text FROM public.course_words WHERE course_id = %L', crs)), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner: INSERT denied',
    pg_temp.as_role('authenticated', a, format('INSERT INTO public.course_words (course_id, phrase, translation) VALUES (%L, ''x'', ''x'') RETURNING 1::text', crs)), 'ERR:42501');
  PERFORM pg_temp.check_eq('anon: UPDATE denied',
    pg_temp.as_role('anon', NULL, 'UPDATE public.course_words SET translation = ''x'' RETURNING 1::text'), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner: DELETE denied',
    pg_temp.as_role('authenticated', a, 'DELETE FROM public.course_words RETURNING 1::text'), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner: replace_course_words EXECUTE denied',
    pg_temp.as_role('authenticated', a, format('SELECT public.replace_course_words(%L::uuid, %L::jsonb)::text', crs, three)), 'ERR:42501');
  PERFORM pg_temp.check_eq('teacher: replace_course_words EXECUTE denied',
    pg_temp.as_role('authenticated', t, format('SELECT public.replace_course_words(%L::uuid, %L::jsonb)::text', crs, three)), 'ERR:42501');
  PERFORM pg_temp.check_eq('anon: replace_course_words EXECUTE denied',
    pg_temp.as_role('anon', NULL, format('SELECT public.replace_course_words(%L::uuid, %L::jsonb)::text', crs, three)), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner: _vocab_lookup EXECUTE denied',
    pg_temp.as_role('authenticated', a, format('SELECT translation FROM public._vocab_lookup(''run'', %L::uuid, NULL, NULL)', crs)), 'ERR:42501');
  PERFORM pg_temp.check_eq('the denials changed nothing',
    pg_temp.rows(crs), 'break the ice=растопить лёд[]|get rid of=избавиться[phrasal verb]|run=бежать[]');

  -- ── 2. The parity cases, one element at a time, on the scratch course (dry run) ──
  FOR c IN SELECT * FROM word_cases LOOP
    r := pg_temp.put(scratch, '[' || c.element || ']', false, true);
    PERFORM pg_temp.check_eq('case ' || left(c.element, 60),
      CASE WHEN r->>'ok' = 'true' THEN NULL ELSE pg_temp.res(r) END,
      CASE WHEN c.want IS NULL THEN NULL ELSE c.want || ':1' END);
  END LOOP;
  PERFORM pg_temp.check_eq('the parity block has its 20 cases', (SELECT count(*)::text FROM word_cases), '20');
  PERFORM pg_temp.check_eq('dry runs wrote nothing', (SELECT count(*)::text FROM course_words WHERE course_id = scratch), '0');

  -- List-level refusals.
  PERFORM pg_temp.check_eq('duplicate phrase_key (case and curly apostrophe aside) refused at its position',
    pg_temp.res(pg_temp.put(scratch, '[{"phrase":"I''d rather","translation":"x"},{"phrase":"run","translation":"y"},{"phrase":"i’d rather","translation":"z"}]')),
    'duplicate:3');
  PERFORM pg_temp.check_eq('not an array refused', pg_temp.res(pg_temp.put(scratch, '{"phrase":"run","translation":"x"}')), 'not_an_array');
  PERFORM pg_temp.check_eq('unknown course refused', pg_temp.res(pg_temp.put(gen_random_uuid(), three)), 'course_not_found');
  PERFORM pg_temp.check_eq('a bad 2nd word refuses the whole list',
    pg_temp.res(pg_temp.put(scratch, '[{"phrase":"run","translation":"x"},{"phrase":"walk","translation":""}]')), 'translation_empty:2');
  PERFORM pg_temp.check_eq('...and nothing was written', (SELECT count(*)::text FROM course_words WHERE course_id = scratch), '0');
  PERFORM pg_temp.check_eq('an empty list is accepted and writes nothing [control]',
    pg_temp.counts(pg_temp.put(scratch, '[]')), '0/0/0/0/0/0/0');
  PERFORM pg_temp.check_eq('trimmed on write',
    (pg_temp.put(scratch, '[{"phrase":"  get rid of ","translation":" избавиться ","note":"  "}]'))->>'ok' || ' ' || pg_temp.rows(scratch),
    'true get rid of=избавиться[]');

  -- ── 3. The merge (owner, 2026-12-18, plan review B) ────────────────────
  -- crs holds: break the ice, get rid of, run. The file: break the ice changed, run the same,
  -- "Get rid of" missing, "take off" new.
  r := pg_temp.put(crs, '[{"phrase":"break the ice","translation":"разрядить обстановку"},{"phrase":"run","translation":"бежать"},{"phrase":"take off","translation":"взлетать"}]', false, true);
  PERFORM pg_temp.check_eq('dry run: added/updated/unchanged/skipped_edited/missing/removed/total', pg_temp.counts(r), '1/1/1/0/1/0/3');
  PERFORM pg_temp.check_eq('dry run: dry_run flag', r->>'dry_run', 'true');
  PERFORM pg_temp.check_eq('dry run wrote nothing',
    pg_temp.rows(crs), 'break the ice=растопить лёд[]|get rid of=избавиться[phrasal verb]|run=бежать[]');

  r := pg_temp.put(crs, '[{"phrase":"break the ice","translation":"разрядить обстановку"},{"phrase":"run","translation":"бежать"},{"phrase":"take off","translation":"взлетать"}]');
  PERFORM pg_temp.check_eq('merge: the same counts as its dry run, total now 4', pg_temp.counts(r), '1/1/1/0/1/0/4');
  PERFORM pg_temp.check_eq('merge: added, updated, the missing word kept',
    pg_temp.rows(crs), 'break the ice=разрядить обстановку[]|get rid of=избавиться[phrasal verb]|run=бежать[]|take off=взлетать[]');
  PERFORM pg_temp.check_eq('merge: an unchanged word keeps its updated_at',
    (SELECT (updated_at = created_at)::text FROM course_words WHERE course_id = crs AND phrase_key = 'run'), 'true');

  -- A Studio edit (AUTH-031 will set edited_at; here postgres stands in for it).
  UPDATE course_words SET translation = 'сломать лёд', edited_at = now() WHERE course_id = crs AND phrase_key = 'break the ice';
  UPDATE course_words SET edited_at = now() WHERE course_id = crs AND phrase_key = 'get rid of';
  r := pg_temp.put(crs, '[{"phrase":"Break the ice","translation":"растопить лёд"},{"phrase":"run","translation":"бегать"},{"phrase":"take off","translation":"взлетать"}]');
  PERFORM pg_temp.check_eq('edited word skipped, unedited updated', pg_temp.counts(r), '0/1/1/1/1/0/4');
  PERFORM pg_temp.check_eq('...the Studio edit survives (phrase spelling too), run is updated',
    pg_temp.rows(crs), 'break the ice=сломать лёд[]|get rid of=избавиться[phrasal verb]|run=бегать[]|take off=взлетать[]');

  -- --prune: missing words go, unless edited in Studio.
  r := pg_temp.put(crs, '[{"phrase":"break the ice","translation":"x"}]', true, true);
  PERFORM pg_temp.check_eq('prune dry run: 2 missing never edited would go (run, take off); get rid of is edited',
    pg_temp.counts(r), '0/0/0/1/3/2/4');
  PERFORM pg_temp.check_eq('...and the dry run wrote nothing', (SELECT count(*)::text FROM course_words WHERE course_id = crs), '4');
  r := pg_temp.put(crs, '[{"phrase":"break the ice","translation":"x"}]', true);
  PERFORM pg_temp.check_eq('prune: removed 2, total 2', pg_temp.counts(r), '0/0/0/1/3/2/2');
  PERFORM pg_temp.check_eq('...the edited words stay',
    pg_temp.rows(crs), 'break the ice=сломать лёд[]|get rid of=избавиться[phrasal verb]');
  r := pg_temp.put(crs, '[{"phrase":"run","translation":"бежать"}]');
  PERFORM pg_temp.check_eq('without --prune nothing is removed [control]', pg_temp.counts(r), '1/0/0/0/2/0/3');

  -- ── 4. _vocab_lookup: the course's list, then the cache ───────────────
  INSERT INTO vocab_translations (phrase_key, lesson_id, sentence_hash, translation, model) VALUES
    ('run', l1, _vocab_sentence_hash('I run every day.'), 'бегаю', 'm'),
    ('walk', l1, _vocab_sentence_hash('I walk to work.'), 'хожу', 'm');
  PERFORM pg_temp.check_eq('list hit, no sentence', pg_temp.lookup('run', crs, l1, NULL), 'бежать/author');
  PERFORM pg_temp.check_eq('list hit beats a cache row for the same sentence',
    pg_temp.lookup('run', crs, l1, _vocab_sentence_hash('I run every day.')), 'бежать/author');
  PERFORM pg_temp.check_eq('list miss falls back to the cache',
    pg_temp.lookup('walk', crs, l1, _vocab_sentence_hash('I walk to work.')), 'хожу/ai');
  PERFORM pg_temp.check_eq('list miss, no sentence: nothing', pg_temp.lookup('walk', crs, l1, NULL), 'none');
  PERFORM pg_temp.check_eq('another course''s list is never read', pg_temp.lookup('run', crs2, m1, NULL), 'none');
  PERFORM pg_temp.check_eq('no course: no list', pg_temp.lookup('run', NULL, NULL, NULL), 'none');

  -- End to end through vocab_add as the learner.
  PERFORM pg_temp.check_eq('vocab_add in crs''s lesson: the author translation',
    pg_temp.add(a, 'run', 'I run every day.', crs, l1), 'бежать/author');
  PERFORM pg_temp.check_eq('vocab_add in crs2''s lesson: crs''s list not read',
    pg_temp.add(a, 'get rid of', 'We must get rid of it.', crs2, m1), '-/-');
  PERFORM pg_temp.check_eq('vocab_add typed, no lesson: no list',
    pg_temp.add(a, 'break the ice', NULL, NULL, NULL), '-/-');

  -- A saved word keeps its translation (owner, 2026-12-18, plan review D).
  PERFORM pg_temp.put(crs, '[{"phrase":"run","translation":"мчаться"}]');
  PERFORM pg_temp.check_eq('a list change never touches a saved word',
    (SELECT translation || '/' || translation_source FROM vocab_words WHERE user_id = a AND phrase_key = 'run'), 'бежать/author');
  PERFORM pg_temp.check_eq('...while the list itself changed [control]',
    (SELECT translation FROM course_words WHERE course_id = crs AND phrase_key = 'run'), 'мчаться');

  -- The course goes, its list goes.
  DELETE FROM courses WHERE id = crs2;
  PERFORM pg_temp.put(scratch, three);
  DELETE FROM courses WHERE id = scratch;
  PERFORM pg_temp.check_eq('a deleted course takes its list', (SELECT count(*)::text FROM course_words WHERE course_id = scratch), '0');

  RAISE NOTICE 'PASS-137 PASS: 137 full protocol, % cells', (SELECT cells FROM pg_temp.tally);
END;
$$;

ROLLBACK;
