-- ============================================================
-- supabase/verify/138_vocab_translation.sql — VOC-003 (#424)
--
-- Full protocol for migration 138. NOT a migration: run after 138 is applied, as postgres. Seeds
-- its own data and ROLLS BACK. A failed assertion aborts with "PASS-138 FAIL: ...". Every denial
-- has a positive control beside it.
-- ============================================================
BEGIN;

CREATE TEMP TABLE tally (cells INTEGER NOT NULL);
INSERT INTO tally VALUES (0);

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
    RAISE EXCEPTION 'PASS-138 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

-- vocab_claim as service_role: the JSON, or {error:'ERR:<sqlstate>'}.
CREATE FUNCTION pg_temp.claim(p_word UUID, p_kind TEXT DEFAULT 'translation')
RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE t TEXT := pg_temp.as_role('service_role', NULL,
  format('SELECT public.vocab_claim(%L::uuid, %L)::text', p_word, p_kind));
BEGIN
  IF t LIKE 'ERR:%' THEN RETURN jsonb_build_object('ok', false, 'error', t); END IF;
  RETURN t::jsonb;
END;
$$;

CREATE FUNCTION pg_temp.fill(p_word UUID, p_claim BIGINT, p_key TEXT, p_tr TEXT, p_model TEXT)
RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE t TEXT := pg_temp.as_role('service_role', NULL,
  format('SELECT public.vocab_fill_translation(%L::uuid, %L::bigint, %L, %L, %L)::text', p_word, p_claim, p_key, p_tr, p_model));
BEGIN
  IF t LIKE 'ERR:%' THEN RETURN jsonb_build_object('ok', false, 'error', t); END IF;
  RETURN t::jsonb;
END;
$$;

-- ok, or the error.
CREATE FUNCTION pg_temp.res(p JSONB)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT CASE WHEN p->>'ok' = 'true' THEN 'ok' ELSE p->>'error' END
$$;

-- A fill's answer as "filled/cached/released".
CREATE FUNCTION pg_temp.flags(p JSONB)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT CASE WHEN p->>'ok' = 'true' THEN concat_ws('/', p->>'filled', p->>'cached', p->>'released') ELSE p->>'error' END
$$;

-- A word's "translation/source/attempts".
CREATE FUNCTION pg_temp.word(p_word UUID)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT COALESCE(translation, '-') || '/' || COALESCE(translation_source, '-') || '/' || translation_attempts
  FROM vocab_words WHERE id = p_word
$$;

DO $$
DECLARE
  a   UUID := gen_random_uuid();  -- a learner
  b   UUID := gen_random_uuid();  -- another learner
  crs UUID; l1 UUID;
  w_lt UUID; w_typed UUID; w_own UUID; w_fail UUID; w_null UUID; w_long UUID; w_key UUID;
  p_old UUID; p_new UUID; p_imp UUID; p_tried UUID; p_ru UUID; p_done UUID;
  w_b UUID; w_cap UUID;
  r JSONB; c1 BIGINT; ids UUID[];
  doc JSONB := '[{"id":"t1","kind":"theory","type":"paragraph"}]';
  sent TEXT := 'I run every day.';
BEGIN
  INSERT INTO auth.users (id, aud, role, email)
  SELECT u, 'authenticated', 'authenticated', 'v138-' || tag || '-' || u || '@verify.test'
  FROM (VALUES (a, 'a'), (b, 'b')) x(u, tag);

  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url, listed)
  VALUES ('v138-a', 'Course A', 'A2', 'published', 'self_paced', 's', 'c', true) RETURNING id INTO crs;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (crs, 1, 'L1', 'l1', 'anyone') RETURNING id INTO l1;
  INSERT INTO lesson_versions (lesson_id, document, source) VALUES (l1, doc, 'editor');
  UPDATE lessons l SET published_version_id = v.id FROM lesson_versions v WHERE v.lesson_id = l.id AND l.id = l1;

  INSERT INTO vocab_words (user_id, phrase, origin, context, course_id, lesson_id) VALUES (a, 'run', 'lesson_text', sent, crs, l1) RETURNING id INTO w_lt;
  INSERT INTO vocab_words (user_id, phrase, origin) VALUES (a, 'break the ice', 'typed') RETURNING id INTO w_typed;
  INSERT INTO vocab_words (user_id, phrase, origin, translation, translation_source) VALUES (a, 'get rid of', 'typed', 'избавиться', 'learner') RETURNING id INTO w_own;
  INSERT INTO vocab_words (user_id, phrase, origin) VALUES (a, 'figure out', 'typed') RETURNING id INTO w_fail;
  INSERT INTO vocab_words (user_id, phrase, origin) VALUES (a, 'qwrtx', 'typed') RETURNING id INTO w_null;
  INSERT INTO vocab_words (user_id, phrase, origin, source_entry_id)
  VALUES (a, 'a very long own note that is far beyond the word rule', 'import', gen_random_uuid()) RETURNING id INTO w_long;
  INSERT INTO vocab_words (user_id, phrase, origin) VALUES (a, 'hang out', 'typed') RETURNING id INTO w_key;

  PERFORM pg_temp.check_eq('seed: users/courses/words',
    (SELECT count(*) FROM auth.users WHERE email LIKE 'v138-%@verify.test')::text || '/' ||
    (SELECT count(*) FROM courses WHERE slug LIKE 'v138-%')::text || '/' ||
    (SELECT count(*) FROM vocab_words WHERE user_id = a)::text, '2/1/7');
  PERFORM pg_temp.check_eq('seed: the long own note is outside the rule',
    (SELECT fits_rule::text FROM vocab_words WHERE id = w_long), 'false');

  -- ── 1. Who may call ───────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('anon: vocab_claim denied',
    pg_temp.as_role('anon', NULL, format('SELECT public.vocab_claim(%L::uuid, ''translation'')::text', w_typed)), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner: vocab_claim on their own word denied',
    pg_temp.as_role('authenticated', a, format('SELECT public.vocab_claim(%L::uuid, ''translation'')::text', w_typed)), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner: vocab_fill_translation denied',
    pg_temp.as_role('authenticated', a, format('SELECT public.vocab_fill_translation(%L::uuid, 1, ''x'', ''x'', ''m'')::text', w_typed)), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner: vocab_pending_translations denied',
    pg_temp.as_role('authenticated', a, 'SELECT count(*)::text FROM public.vocab_pending_translations(10)'), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner: vocab_purge_claims denied',
    pg_temp.as_role('authenticated', a, 'SELECT public.vocab_purge_claims()::text'), 'ERR:42501');
  PERFORM pg_temp.check_eq('anon: vocab_purge_claims denied',
    pg_temp.as_role('anon', NULL, 'SELECT public.vocab_purge_claims()::text'), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner: reads no claim rows',
    pg_temp.as_role('authenticated', a, 'SELECT count(*)::text FROM public.vocab_ai_claims'), 'ERR:42501');
  PERFORM pg_temp.check_eq('service_role: vocab_pending_translations runs [positive control]',
    (pg_temp.as_role('service_role', NULL, 'SELECT count(*)::text FROM public.vocab_pending_translations(10)') NOT LIKE 'ERR:%')::text, 'true');
  PERFORM pg_temp.check_eq('service_role: vocab_purge_claims runs [positive control]',
    (pg_temp.as_role('service_role', NULL, 'SELECT public.vocab_purge_claims()::text') NOT LIKE 'ERR:%')::text, 'true');

  -- ── 2. vocab_claim ────────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('claim: unknown word', pg_temp.res(pg_temp.claim(gen_random_uuid())), 'not_found');
  PERFORM pg_temp.check_eq('claim: bad kind', pg_temp.res(pg_temp.claim(w_typed, 'video')), 'bad_kind');
  PERFORM pg_temp.check_eq('claim: a word that has a translation', pg_temp.res(pg_temp.claim(w_own)), 'not_needed');
  PERFORM pg_temp.check_eq('claim: a word outside the rule', pg_temp.res(pg_temp.claim(w_long)), 'not_needed');
  r := pg_temp.claim(w_lt);
  PERFORM pg_temp.check_eq('claim: a pending word [positive control]', pg_temp.res(r), 'ok');
  PERFORM pg_temp.check_eq('claim: carries what the call needs',
    concat_ws('|', r->>'phrase', r->>'phrase_key', r->>'context', r->>'origin'), 'run|run|' || sent || '|lesson_text');
  PERFORM pg_temp.check_eq('claim: the row names the word and the learner',
    (SELECT user_id = a AND word_id = w_lt FROM vocab_ai_claims WHERE id = (r->>'claim_id')::bigint)::text, 'true');
  PERFORM pg_temp.check_eq('claim: a second claim of the same word is in flight', pg_temp.res(pg_temp.claim(w_lt)), 'in_flight');
  PERFORM pg_temp.check_eq('claim: the speech kind of the same word is not [positive control]',
    pg_temp.res(pg_temp.claim(w_lt, 'speech')), 'ok');
  UPDATE vocab_ai_claims SET claimed_at = now() - interval '3 minutes' WHERE word_id = w_lt AND kind = 'translation';
  PERFORM pg_temp.check_eq('claim: a claim over 2 minutes old is no longer in flight', pg_temp.res(pg_temp.claim(w_lt)), 'ok');

  -- The cap: learner b, 50 claims in the window.
  INSERT INTO vocab_words (user_id, phrase, origin) VALUES (b, 'make ends meet', 'typed') RETURNING id INTO w_b;
  INSERT INTO vocab_words (user_id, phrase, origin) VALUES (b, 'under the weather', 'typed') RETURNING id INTO w_cap;
  INSERT INTO vocab_ai_claims (user_id, kind, claimed_at)
  SELECT b, 'translation', now() - interval '25 hours' FROM generate_series(1, 30);
  INSERT INTO vocab_ai_claims (user_id, kind, claimed_at)
  SELECT b, 'translation', now() - (g || ' minutes')::interval FROM generate_series(1, 49) g;
  PERFORM pg_temp.check_eq('cap: 49 in the window, claims older than 24 h ignored [positive control]',
    pg_temp.res(pg_temp.claim(w_b)), 'ok');
  r := pg_temp.claim(w_cap);
  PERFORM pg_temp.check_eq('cap: the 51st in the window is refused', pg_temp.res(r), 'daily_cap');
  PERFORM pg_temp.check_eq('cap: retry_at is when the oldest of the newest 50 leaves the window',
    ((r->>'retry_at')::timestamptz = now() - interval '49 minutes' + interval '24 hours')::text, 'true');
  PERFORM pg_temp.check_eq('cap: nothing was inserted for the refused claim',
    (SELECT count(*) FROM vocab_ai_claims WHERE word_id = w_cap)::text, '0');
  PERFORM pg_temp.check_eq('cap: speech is counted on its own [positive control]', pg_temp.res(pg_temp.claim(w_cap, 'speech')), 'ok');
  PERFORM pg_temp.check_eq('cap: learner a is not affected by b [positive control]', pg_temp.res(pg_temp.claim(w_typed)), 'ok');

  -- ── 3. vocab_fill_translation ─────────────────────────────────────────
  c1 := (SELECT id FROM vocab_ai_claims WHERE word_id = w_lt AND kind = 'translation' ORDER BY claimed_at DESC LIMIT 1);
  PERFORM pg_temp.check_eq('fill: an answer for a changed phrase is dropped',
    pg_temp.flags(pg_temp.fill(w_lt, c1, 'walk', 'ходить', 'claude-haiku-5-5')), 'false/false/false');
  PERFORM pg_temp.check_eq('fill: ...and the word is untouched', pg_temp.word(w_lt), '-/-/0');
  PERFORM pg_temp.check_eq('fill: too long is refused',
    pg_temp.res(pg_temp.fill(w_lt, c1, 'run', repeat('а', 101), 'claude-haiku-5-5')), 'translation_too_long');
  PERFORM pg_temp.check_eq('fill: a lesson_text word, filled and cached',
    pg_temp.flags(pg_temp.fill(w_lt, c1, 'run', '  бегать  ', 'claude-haiku-5-5')), 'true/true/false');
  PERFORM pg_temp.check_eq('fill: the word has it, trimmed, source ai', pg_temp.word(w_lt), 'бегать/ai/0');
  PERFORM pg_temp.check_eq('fill: the cache row is under the word''s lesson and sentence, no user id',
    (SELECT translation || '/' || model FROM vocab_translations
     WHERE phrase_key = 'run' AND lesson_id = l1 AND sentence_hash = _vocab_sentence_hash(sent)), 'бегать/claude-haiku-5-5');
  PERFORM pg_temp.check_eq('fill: the cache table has no user column',
    (SELECT count(*) FROM information_schema.columns WHERE table_name = 'vocab_translations' AND column_name ILIKE '%user%')::text, '0');
  PERFORM pg_temp.check_eq('fill: the claim of a paid call stands', (SELECT count(*) FROM vocab_ai_claims WHERE id = c1)::text, '1');
  PERFORM pg_temp.check_eq('fill: a second fill does not overwrite', pg_temp.flags(pg_temp.fill(w_lt, c1, 'run', 'мчаться', 'm')), 'false/false/false');
  PERFORM pg_temp.check_eq('fill: ...the first translation stays', pg_temp.word(w_lt), 'бегать/ai/0');

  c1 := (SELECT id FROM vocab_ai_claims WHERE word_id = w_typed);
  PERFORM pg_temp.check_eq('fill: a typed word is filled, never cached',
    pg_temp.flags(pg_temp.fill(w_typed, c1, 'break the ice', 'растопить лёд', 'claude-haiku-5-5')), 'true/false/false');
  PERFORM pg_temp.check_eq('fill: no cache row for the typed phrase',
    (SELECT count(*) FROM vocab_translations WHERE phrase_key = 'break the ice')::text, '0');

  PERFORM pg_temp.check_eq('fill: the learner''s own translation survives',
    pg_temp.flags(pg_temp.fill(w_own, NULL, 'get rid of', 'избавляться', 'claude-haiku-5-5')), 'false/false/false');
  PERFORM pg_temp.check_eq('fill: ...unchanged', pg_temp.word(w_own), 'избавиться/learner/0');

  INSERT INTO vocab_ai_claims (user_id, kind, word_id) VALUES (a, 'translation', w_fail) RETURNING id INTO c1;
  PERFORM pg_temp.check_eq('fill: a call that never answered releases its claim',
    pg_temp.flags(pg_temp.fill(w_fail, c1, 'figure out', NULL, NULL)), 'false/false/true');
  PERFORM pg_temp.check_eq('fill: ...the claim is gone', (SELECT count(*) FROM vocab_ai_claims WHERE id = c1)::text, '0');
  PERFORM pg_temp.check_eq('fill: ...one attempt counted, still pending', pg_temp.word(w_fail), '-/-/1');
  PERFORM pg_temp.fill(w_fail, NULL, 'figure out', NULL, NULL);
  PERFORM pg_temp.fill(w_fail, NULL, 'figure out', NULL, NULL);
  PERFORM pg_temp.fill(w_fail, NULL, 'figure out', NULL, NULL);
  PERFORM pg_temp.check_eq('fill: attempts stop at 3', pg_temp.word(w_fail), '-/-/3');

  INSERT INTO vocab_ai_claims (user_id, kind, word_id) VALUES (a, 'translation', w_null) RETURNING id INTO c1;
  PERFORM pg_temp.check_eq('fill: the model answered nothing',
    pg_temp.flags(pg_temp.fill(w_null, c1, 'qwrtx', NULL, 'claude-haiku-5-5')), 'false/false/false');
  PERFORM pg_temp.check_eq('fill: ...not retried, the paid claim stands',
    pg_temp.word(w_null) || '/' || (SELECT count(*) FROM vocab_ai_claims WHERE id = c1)::text, '-/-/3/1');

  -- A changed phrase resets the attempts; a capital letter does not.
  UPDATE vocab_words SET translation_attempts = 2 WHERE id = w_key;
  UPDATE vocab_words SET phrase = 'Hang out' WHERE id = w_key;
  PERFORM pg_temp.check_eq('trigger: a case change keeps the attempts', pg_temp.word(w_key), '-/-/2');
  UPDATE vocab_words SET phrase = 'hang around' WHERE id = w_key;
  PERFORM pg_temp.check_eq('trigger: a new phrase resets them', pg_temp.word(w_key), '-/-/0');

  -- ── 4. vocab_pending_translations ─────────────────────────────────────
  INSERT INTO vocab_words (user_id, phrase, origin, created_at) VALUES (a, 'old pending', 'typed', timestamptz '2000-01-01') RETURNING id INTO p_old;
  INSERT INTO vocab_words (user_id, phrase, origin, created_at) VALUES (a, 'new pending', 'typed', now() - interval '5 minutes') RETURNING id INTO p_new;
  INSERT INTO vocab_words (user_id, phrase, origin, source_entry_id, created_at)
  VALUES (a, 'imported', 'import', gen_random_uuid(), timestamptz '2000-01-01') RETURNING id INTO p_imp;
  INSERT INTO vocab_words (user_id, phrase, origin, translation_attempts, created_at)
  VALUES (a, 'tried thrice', 'typed', 3, timestamptz '2000-01-01') RETURNING id INTO p_tried;
  INSERT INTO vocab_words (user_id, phrase, origin, created_at) VALUES (a, 'скучать', 'typed', timestamptz '2000-01-01') RETURNING id INTO p_ru;
  INSERT INTO vocab_words (user_id, phrase, origin, translation, translation_source, created_at)
  VALUES (a, 'done', 'typed', 'готово', 'ai', timestamptz '2000-01-01') RETURNING id INTO p_done;
  UPDATE vocab_words SET created_at = timestamptz '2000-01-01' WHERE id = w_long;
  -- Dated 2000-01-01 so they sort ahead of the local stack's seeded words (the limit is 500).
  ids := ARRAY(SELECT x FROM vocab_pending_translations(500) x);
  PERFORM pg_temp.check_eq('pending: an old pending word is listed [positive control]', (p_old = ANY(ids))::text, 'true');
  PERFORM pg_temp.check_eq('pending: under 10 minutes old is not', (p_new = ANY(ids))::text, 'false');
  PERFORM pg_temp.check_eq('pending: an imported own note is not', (p_imp = ANY(ids))::text, 'false');
  PERFORM pg_temp.check_eq('pending: 3 failed attempts is not', (p_tried = ANY(ids))::text, 'false');
  PERFORM pg_temp.check_eq('pending: Cyrillic is not', (p_ru = ANY(ids))::text, 'false');
  PERFORM pg_temp.check_eq('pending: a translated word is not', (p_done = ANY(ids))::text, 'false');
  PERFORM pg_temp.check_eq('pending: outside the rule is not', (w_long = ANY(ids))::text, 'false');
  PERFORM pg_temp.check_eq('pending: the limit is honoured',
    (SELECT count(*) FROM vocab_pending_translations(1))::text, '1');

  -- ── 5. vocab_purge_claims ─────────────────────────────────────────────
  DELETE FROM vocab_ai_claims WHERE user_id IN (a, b);
  INSERT INTO vocab_ai_claims (user_id, kind, claimed_at) VALUES
    (a, 'translation', now() - interval '49 hours'), (a, 'translation', now() - interval '47 hours');
  PERFORM pg_temp.check_eq('purge: one claim older than 48 h removed',
    (pg_temp.as_role('service_role', NULL, 'SELECT public.vocab_purge_claims()::text')::integer >= 1)::text, 'true');
  PERFORM pg_temp.check_eq('purge: the 47 h claim is kept [positive control]',
    (SELECT count(*) FROM vocab_ai_claims WHERE user_id = a)::text, '1');

  -- ── 6. The ledger ─────────────────────────────────────────────────────
  -- record_provider_usage returns void, so a success reads as NULL.
  PERFORM pg_temp.check_eq('ledger: vocab_translation is a feature [positive control]',
    COALESCE(pg_temp.as_role('service_role', NULL,
      'SELECT public.record_provider_usage(''anthropic'', ''vocab_translation'', ''claude-haiku-5-5'', ''v138-translate'', 50, 10, 0, 700, NULL, ''ok'')::text'), 'ok'), 'ok');
  PERFORM pg_temp.check_eq('ledger: ...the row is there',
    (SELECT count(*) FROM provider_usage_events WHERE feature = 'vocab_translation' AND step = 'v138-translate')::text, '1');
  PERFORM pg_temp.check_eq('ledger: the row has no user column',
    (SELECT count(*) FROM information_schema.columns WHERE table_name = 'provider_usage_events' AND column_name ILIKE '%user%')::text, '0');
  PERFORM pg_temp.check_eq('ledger: an unknown feature is refused',
    pg_temp.as_role('service_role', NULL,
      'SELECT public.record_provider_usage(''anthropic'', ''bogus'', ''m'', NULL, 1, 1, 0, 0, NULL, ''ok'')::text'), 'ERR:23514');

  -- ── 7. Erasure ────────────────────────────────────────────────────────
  INSERT INTO vocab_ai_claims (user_id, kind, word_id) VALUES (b, 'translation', w_b);
  PERFORM pg_temp.check_eq('erasure: delete_my_account runs [positive control]',
    (pg_temp.as_role('authenticated', b, 'SELECT public.delete_my_account()::text') NOT LIKE 'ERR:%')::text, 'true');
  PERFORM pg_temp.check_eq('erasure: b''s words and claims are gone',
    (SELECT count(*) FROM vocab_words WHERE user_id = b)::text || '/' || (SELECT count(*) FROM vocab_ai_claims WHERE user_id = b)::text, '0/0');
  PERFORM pg_temp.check_eq('erasure: the cache row from a''s word stays (it has no user)',
    (SELECT count(*) FROM vocab_translations WHERE phrase_key = 'run' AND lesson_id = l1)::text, '1');

  RAISE NOTICE 'PASS-138 PASS: 138 full protocol, % cells', (SELECT cells FROM pg_temp.tally);
END;
$$;

ROLLBACK;
