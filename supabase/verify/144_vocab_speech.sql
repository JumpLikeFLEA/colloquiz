-- ============================================================
-- supabase/verify/144_vocab_speech.sql — VOC-004 (#425)
--
-- Full protocol for migration 144. NOT a migration: run after 144 is applied, as postgres. Seeds
-- its own data and ROLLS BACK. A failed assertion aborts with "PASS-144 FAIL: ...". Every denial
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
    RAISE EXCEPTION 'PASS-144 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

-- vocab_fill_audio as service_role: "result" (or "result/words"), else the error.
CREATE FUNCTION pg_temp.fill(p_word UUID, p_claim BIGINT, p_key TEXT, p_path TEXT, p_bytes INTEGER)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
  t TEXT := pg_temp.as_role('service_role', NULL,
    format('SELECT public.vocab_fill_audio(%L::uuid, %L::bigint, %L, %L, %L, %L::integer)::text',
           p_word, p_claim, p_key, 'en-US-Chirp3-HD-Leda', p_path, p_bytes));
  j JSONB;
BEGIN
  IF t LIKE 'ERR:%' THEN RETURN t; END IF;
  j := t::jsonb;
  IF j->>'ok' <> 'true' THEN RETURN j->>'error'; END IF;
  RETURN concat_ws('/', j->>'result', j->>'words');
END;
$$;

CREATE FUNCTION pg_temp.claim(p_word UUID)
RETURNS BIGINT LANGUAGE plpgsql AS $$
DECLARE t TEXT := pg_temp.as_role('service_role', NULL,
  format('SELECT public.vocab_claim(%L::uuid, %L)::text', p_word, 'speech'));
BEGIN
  IF t LIKE 'ERR:%' OR (t::jsonb)->>'ok' <> 'true' THEN RETURN NULL; END IF;
  RETURN ((t::jsonb)->>'claim_id')::bigint;
END;
$$;

CREATE FUNCTION pg_temp.key(p_word UUID)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT COALESCE(audio_key, '-') FROM vocab_words WHERE id = p_word
$$;

DO $$
DECLARE
  voice TEXT := 'en-US-Chirp3-HD-Leda';
  a   UUID := gen_random_uuid();  -- a learner
  b   UUID := gen_random_uuid();  -- another learner
  adm UUID := gen_random_uuid();  -- an admin
  cap UUID := gen_random_uuid();  -- a learner near the speech cap (section 6b)
  crs UUID; l1 UUID;
  w_a UUID; w_b UUID; w_late UUID; w_typed UUID; w_fix UUID; w_stale UUID; w_fail UUID;
  w_imp UUID; w_ru UUID; w_new UUID; w_edit UUID;
  shared_run TEXT;
  p1 TEXT := 'private/' || gen_random_uuid() || '.mp3';
  p2 TEXT := 'private/' || gen_random_uuid() || '.mp3';
  p_orphan TEXT := 'private/' || gen_random_uuid() || '.mp3';
  p_young TEXT := 'private/' || gen_random_uuid() || '.mp3';
  c1 BIGINT; r TEXT; ids UUID[]; names TEXT[]; cap_words UUID[];
  base_rows TEXT; base_sum TEXT;  -- the ledger before this run (the local run leaves real rows)
  doc JSONB := '[{"id":"t1","kind":"theory","type":"paragraph"}]';
  sent TEXT := 'I run every day.';
BEGIN
  INSERT INTO auth.users (id, aud, role, email)
  SELECT u, 'authenticated', 'authenticated', 'v144-' || tag || '-' || u || '@verify.test'
  FROM (VALUES (a, 'a'), (b, 'b'), (adm, 'adm'), (cap, 'cap')) x(u, tag);
  UPDATE profiles SET role = 'admin' WHERE id = adm;

  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url, listed)
  VALUES ('v144-a', 'Course A', 'A2', 'published', 'self_paced', 's', 'c', true) RETURNING id INTO crs;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (crs, 1, 'L1', 'l1', 'anyone') RETURNING id INTO l1;
  INSERT INTO lesson_versions (lesson_id, document, source) VALUES (l1, doc, 'editor');
  UPDATE lessons l SET published_version_id = v.id FROM lesson_versions v WHERE v.lesson_id = l.id AND l.id = l1;

  INSERT INTO vocab_words (user_id, phrase, origin, context, course_id, lesson_id) VALUES (a, 'run', 'lesson_text', sent, crs, l1) RETURNING id INTO w_a;
  INSERT INTO vocab_words (user_id, phrase, origin, context, course_id, lesson_id) VALUES (b, 'run', 'lesson_text', sent, crs, l1) RETURNING id INTO w_b;
  INSERT INTO vocab_words (user_id, phrase, origin) VALUES (a, 'break the ice', 'typed') RETURNING id INTO w_typed;
  INSERT INTO vocab_words (user_id, phrase, origin) VALUES (a, 'figure out', 'fix') RETURNING id INTO w_fix;
  INSERT INTO vocab_words (user_id, phrase, origin) VALUES (a, 'hang out', 'typed') RETURNING id INTO w_stale;
  INSERT INTO vocab_words (user_id, phrase, origin) VALUES (a, 'qwrtx', 'typed') RETURNING id INTO w_fail;
  INSERT INTO vocab_words (user_id, phrase, origin, source_entry_id) VALUES (a, 'look up', 'import', gen_random_uuid()) RETURNING id INTO w_imp;
  INSERT INTO vocab_words (user_id, phrase, origin) VALUES (a, 'привет', 'typed') RETURNING id INTO w_ru;
  INSERT INTO vocab_words (user_id, phrase, origin) VALUES (a, 'give up', 'typed') RETURNING id INTO w_edit;
  -- Everything above is old enough for the sweep, and older than any seeded word, so it sorts
  -- first in the sweep's oldest-first list; w_new (below) is under 10 minutes old.
  UPDATE vocab_words SET created_at = '2000-01-01' WHERE user_id IN (a, b);
  INSERT INTO vocab_words (user_id, phrase, origin) VALUES (b, 'take off', 'typed') RETURNING id INTO w_new;

  -- ── 1. The bucket ─────────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('bucket: public, 256 KiB, audio/mpeg only',
    (SELECT public::text || '/' || file_size_limit || '/' || array_to_string(allowed_mime_types, ',') FROM storage.buckets WHERE id = 'vocab-audio'),
    'true/262144/audio/mpeg');
  PERFORM pg_temp.check_eq('bucket: no storage.objects policy names vocab-audio',
    (SELECT count(*) FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects'
       AND (COALESCE(qual, '') || COALESCE(with_check, '')) LIKE '%vocab-audio%')::text, '0');
  PERFORM pg_temp.check_eq('bucket: the same query finds avatars'' policies [positive control]',
    ((SELECT count(*) FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects'
       AND (COALESCE(qual, '') || COALESCE(with_check, '')) LIKE '%avatars%') > 0)::text, 'true');

  INSERT INTO storage.objects (bucket_id, name, created_at) VALUES
    ('vocab-audio', p1, '2000-01-01'),
    ('vocab-audio', p_orphan, '2000-01-01'),
    ('vocab-audio', p_young, now()),
    ('vocab-audio', 'shared/' || repeat('0', 64) || '.mp3', '2000-01-01');
  -- Counted by name: the local bucket also holds real clips from the pipeline's local run.
  PERFORM pg_temp.check_eq('storage: postgres sees the 4 seeded objects [positive control]',
    (SELECT count(*) FROM storage.objects WHERE bucket_id = 'vocab-audio'
       AND name IN (p1, p_orphan, p_young, 'shared/' || repeat('0', 64) || '.mp3'))::text, '4');
  PERFORM pg_temp.check_eq('storage: a learner lists none of them',
    pg_temp.as_role('authenticated', a, 'SELECT count(*)::text FROM storage.objects WHERE bucket_id = ''vocab-audio'''), '0');
  PERFORM pg_temp.check_eq('storage: anon lists none of them',
    pg_temp.as_role('anon', NULL, 'SELECT count(*)::text FROM storage.objects WHERE bucket_id = ''vocab-audio'''), '0');
  PERFORM pg_temp.check_eq('storage: a learner cannot upload a clip',
    pg_temp.as_role('authenticated', a, format('INSERT INTO storage.objects (bucket_id, name) VALUES (''vocab-audio'', %L) RETURNING name', 'private/' || gen_random_uuid() || '.mp3')),
    'ERR:42501');
  PERFORM pg_temp.check_eq('storage: the same learner can upload their own avatar [positive control]',
    (pg_temp.as_role('authenticated', a, format('INSERT INTO storage.objects (bucket_id, name, owner) VALUES (''avatars'', %L, %L::uuid) RETURNING name', a || '/x.png', a)) NOT LIKE 'ERR:%')::text,
    'true');
  -- storage.protect_delete (Supabase) refuses every SQL delete with 42501, whatever the policies.
  PERFORM pg_temp.check_eq('storage: a learner cannot delete a clip',
    pg_temp.as_role('authenticated', a, format('WITH d AS (DELETE FROM storage.objects WHERE bucket_id = ''vocab-audio'' AND name = %L RETURNING 1) SELECT count(*)::text FROM d', p_orphan)),
    'ERR:42501');
  PERFORM pg_temp.check_eq('storage: a learner cannot rename a clip (0 rows: no policy)',
    pg_temp.as_role('authenticated', a, format('WITH u AS (UPDATE storage.objects SET name = %L WHERE bucket_id = ''vocab-audio'' AND name = %L RETURNING 1) SELECT count(*)::text FROM u', 'private/stolen.mp3', p_orphan)),
    '0');
  PERFORM pg_temp.check_eq('storage: the same statement as postgres touches the row [positive control]',
    pg_temp.as_role('postgres', NULL, format('WITH u AS (UPDATE storage.objects SET name = %L WHERE bucket_id = ''vocab-audio'' AND name = %L RETURNING 1) SELECT count(*)::text FROM u', p_orphan, p_orphan)),
    '1');
  PERFORM pg_temp.check_eq('storage: the clip is still there afterwards',
    (SELECT count(*) FROM storage.objects WHERE bucket_id = 'vocab-audio' AND name = p_orphan)::text, '1');

  -- ── 2. The ledger ─────────────────────────────────────────────────────
  -- Measured as a difference from what is already there: the local stack keeps the google rows
  -- of the pipeline's real local run.
  base_rows := (SELECT count(*) FROM provider_usage_events WHERE provider = 'google' AND feature = 'vocab_speech')::text;
  base_sum := COALESCE(pg_temp.as_role('authenticated', adm, 'SELECT sum(characters)::text FROM public.admin_usage_summary(now() - interval ''1 day'', now() + interval ''1 day'') WHERE provider = ''google'''), '0');
  PERFORM pg_temp.check_eq('ledger: a google speech row with characters [positive control]',
    COALESCE(pg_temp.as_role('service_role', NULL, 'SELECT public.record_provider_usage(p_provider => ''google'', p_feature => ''vocab_speech'', p_model => ''en-US-Chirp3-HD-Leda'', p_step => NULL, p_input_tokens => NULL, p_output_tokens => NULL, p_cache_write_tokens => NULL, p_cache_read_tokens => NULL, p_audio_seconds => NULL, p_outcome => ''ok'', p_characters => 39)::text'), 'ok'),
    'ok');
  PERFORM pg_temp.check_eq('ledger: ... and it is stored with its characters',
    (SELECT (count(*) - base_rows::bigint) || '/' || (array_agg(characters ORDER BY id DESC))[1] FROM provider_usage_events WHERE provider = 'google' AND feature = 'vocab_speech')::text, '1/39');
  PERFORM pg_temp.check_eq('ledger: a google row with tokens is refused',
    pg_temp.as_role('service_role', NULL, 'SELECT public.record_provider_usage(''google'', ''vocab_speech'', ''m'', NULL, 5, NULL, NULL, NULL, NULL, ''ok'', 39)::text'),
    'ERR:23514');
  PERFORM pg_temp.check_eq('ledger: a claude row with characters is refused',
    pg_temp.as_role('service_role', NULL, 'SELECT public.record_provider_usage(''anthropic'', ''vocab_translation'', ''m'', NULL, 5, 1, NULL, NULL, NULL, ''ok'', 39)::text'),
    'ERR:23514');
  PERFORM pg_temp.check_eq('ledger: the ten-argument named call (code before 144) still binds [positive control]',
    COALESCE(pg_temp.as_role('service_role', NULL, 'SELECT public.record_provider_usage(p_provider => ''anthropic'', p_feature => ''vocab_translation'', p_model => ''claude-haiku-5-5'', p_step => NULL, p_input_tokens => 300, p_output_tokens => 20, p_cache_write_tokens => NULL, p_cache_read_tokens => NULL, p_audio_seconds => NULL, p_outcome => ''ok'')::text'), 'ok'),
    'ok');
  PERFORM pg_temp.check_eq('ledger: a feature outside the list is still refused',
    pg_temp.as_role('service_role', NULL, 'SELECT public.record_provider_usage(''google'', ''vocab_other'', ''m'', NULL, NULL, NULL, NULL, NULL, NULL, ''ok'', 1)::text'),
    'ERR:23514');
  PERFORM pg_temp.check_eq('ledger: a learner cannot record usage',
    pg_temp.as_role('authenticated', a, 'SELECT public.record_provider_usage(''google'', ''vocab_speech'', ''m'', NULL, NULL, NULL, NULL, NULL, NULL, ''ok'', 1)::text'),
    'ERR:42501');
  PERFORM pg_temp.check_eq('ledger: the admin summary sums characters (39 seeded today)',
    (pg_temp.as_role('authenticated', adm, 'SELECT sum(characters)::text FROM public.admin_usage_summary(now() - interval ''1 day'', now() + interval ''1 day'') WHERE provider = ''google''')::bigint - base_sum::bigint)::text,
    '39');
  PERFORM pg_temp.check_eq('ledger: a learner cannot read the summary',
    pg_temp.as_role('authenticated', a, 'SELECT count(*)::text FROM public.admin_usage_summary(now() - interval ''1 day'', now() + interval ''1 day'')'),
    'ERR:42501');

  -- ── 3. Path cases (lib/vocabulary/speech/clipPath.test.ts asserts the same) ─
  PERFORM pg_temp.check_eq('path: break the ice',
    _vocab_shared_audio_path('break the ice', voice),
    'shared/4fc19d1e3fe2b3006f53564d772bb734b4832a2f6dba4c7c220eee9e67b7e922.mp3');
  PERFORM pg_temp.check_eq('path: café au lait (UTF-8)',
    _vocab_shared_audio_path('café au lait', voice),
    'shared/aa41629c69b8802f205b74773492c8a3a069b006ecc8e5d8ea5163066bfaad65.mp3');
  shared_run := _vocab_shared_audio_path('run', voice);

  -- ── 4. The shared clip ────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('shared: nothing recorded for run yet',
    COALESCE(pg_temp.as_role('service_role', NULL, format('SELECT public.vocab_audio_for(%L, %L)', 'run', voice)), 'NULL'), 'NULL');
  c1 := pg_temp.claim(w_a);
  PERFORM pg_temp.check_eq('shared: a speech claim for a''s word [positive control for the cap path]', (c1 IS NOT NULL)::text, 'true');
  PERFORM pg_temp.check_eq('shared: the fill reaches both learners'' lesson_text words',
    pg_temp.fill(w_a, c1, 'run', shared_run, 6912), 'filled/2');
  PERFORM pg_temp.check_eq('shared: a and b both have the shared path',
    (pg_temp.key(w_a) = shared_run AND pg_temp.key(w_b) = shared_run)::text, 'true');
  PERFORM pg_temp.check_eq('shared: one vocab_audio row, with its bytes',
    (SELECT count(*) || '/' || max(bytes) FROM vocab_audio WHERE phrase_key = 'run')::text, '1/6912');
  PERFORM pg_temp.check_eq('shared: vocab_audio_for now finds it',
    pg_temp.as_role('service_role', NULL, format('SELECT public.vocab_audio_for(%L, %L)', 'run', voice)), shared_run);
  INSERT INTO vocab_words (user_id, phrase, origin, context, course_id, lesson_id)
  VALUES (adm, 'run', 'lesson_text', sent, crs, l1) RETURNING id INTO w_late;
  PERFORM pg_temp.check_eq('shared: a later lesson_text word is filled from the record, no bytes needed',
    pg_temp.fill(w_late, NULL, 'run', shared_run, NULL), 'filled/1');
  PERFORM pg_temp.check_eq('shared: a fill again on a filled word answers done',
    pg_temp.fill(w_a, NULL, 'run', shared_run, NULL), 'done');

  -- ── 5. Private clips (0332 4.4) ───────────────────────────────────────
  PERFORM pg_temp.check_eq('private: a typed word cannot take a shared path',
    pg_temp.fill(w_typed, NULL, 'break the ice', _vocab_shared_audio_path('break the ice', voice), 8736), 'bad_path');
  PERFORM pg_temp.check_eq('private: ... and nothing was written to the shared store',
    (SELECT count(*) FROM vocab_audio WHERE phrase_key = 'break the ice')::text, '0');
  PERFORM pg_temp.check_eq('private: the typed word takes a private path [positive control]',
    pg_temp.fill(w_typed, NULL, 'break the ice', p1, 8736), 'filled/1');
  PERFORM pg_temp.check_eq('private: only that word has it', pg_temp.key(w_typed), p1);
  PERFORM pg_temp.check_eq('private: a fix word takes a private path',
    pg_temp.fill(w_fix, NULL, 'figure out', p2, 6624), 'filled/1');
  PERFORM pg_temp.check_eq('private: a lesson_text word cannot take a private path',
    pg_temp.fill(w_b, NULL, 'run', 'private/' || gen_random_uuid() || '.mp3', 100), 'bad_path');
  PERFORM pg_temp.check_eq('private: a malformed private path is refused',
    pg_temp.fill(w_stale, NULL, 'hang out', 'private/x.mp3', 100), 'bad_path');
  PERFORM pg_temp.check_eq('private: a second clip for a filled word answers done',
    pg_temp.fill(w_typed, NULL, 'break the ice', 'private/' || gen_random_uuid() || '.mp3', 100), 'done');
  PERFORM pg_temp.check_eq('private: the first clip is kept', pg_temp.key(w_typed), p1);
  UPDATE vocab_words SET phrase = 'hang around' WHERE id = w_stale;
  PERFORM pg_temp.check_eq('private: a word whose phrase changed answers stale',
    pg_temp.fill(w_stale, NULL, 'hang out', 'private/' || gen_random_uuid() || '.mp3', 100), 'stale');
  PERFORM pg_temp.check_eq('private: ... and has no clip', pg_temp.key(w_stale), '-');
  PERFORM pg_temp.check_eq('private: a deleted word answers stale',
    pg_temp.fill(gen_random_uuid(), NULL, 'nothing', 'private/' || gen_random_uuid() || '.mp3', 100), 'stale');

  -- ── 6. Failures and the attempt limit ─────────────────────────────────
  c1 := pg_temp.claim(w_fail);
  PERFORM pg_temp.check_eq('failure: a claim exists before the failure',
    (SELECT count(*) FROM vocab_ai_claims WHERE id = c1)::text, '1');
  PERFORM pg_temp.check_eq('failure: a failed generation is released', pg_temp.fill(w_fail, c1, 'qwrtx', NULL, NULL), 'released');
  PERFORM pg_temp.check_eq('failure: the claim is gone and the attempt counted',
    (SELECT count(*) FROM vocab_ai_claims WHERE id = c1)::text || '/' || (SELECT speech_attempts FROM vocab_words WHERE id = w_fail), '0/1');
  PERFORM pg_temp.check_eq('pending: the word with 1 failed attempt is still listed',
    (w_fail = ANY (ARRAY(SELECT * FROM vocab_pending_audio(100))))::text, 'true');
  PERFORM pg_temp.fill(w_fail, NULL, 'qwrtx', NULL, NULL);
  PERFORM pg_temp.fill(w_fail, NULL, 'qwrtx', NULL, NULL);
  PERFORM pg_temp.fill(w_fail, NULL, 'qwrtx', NULL, NULL);
  PERFORM pg_temp.check_eq('failure: the attempts stop at 3', (SELECT speech_attempts FROM vocab_words WHERE id = w_fail)::text, '3');
  PERFORM pg_temp.check_eq('pending: a word at 3 attempts is not listed',
    (w_fail = ANY (ARRAY(SELECT * FROM vocab_pending_audio(100))))::text, 'false');
  UPDATE vocab_words SET speech_attempts = 0 WHERE id = w_fail;
  PERFORM pg_temp.check_eq('pending: a hand reset to 0 lists it again',
    (w_fail = ANY (ARRAY(SELECT * FROM vocab_pending_audio(100))))::text, 'true');

  ids := ARRAY(SELECT * FROM vocab_pending_audio(100));
  PERFORM pg_temp.check_eq('pending: a typed word with no clip is listed [positive control]', (w_edit = ANY (ids))::text, 'true');
  PERFORM pg_temp.check_eq('pending: a word with a clip is not', (w_typed = ANY (ids) OR w_a = ANY (ids))::text, 'false');
  PERFORM pg_temp.check_eq('pending: an imported own note is not', (w_imp = ANY (ids))::text, 'false');
  PERFORM pg_temp.check_eq('pending: a Russian phrase is not', (w_ru = ANY (ids))::text, 'false');
  PERFORM pg_temp.check_eq('pending: a word under 10 minutes old is not', (w_new = ANY (ids))::text, 'false');

  -- ── 6b. The speech cap in the sweep's list ────────────────────────────
  -- A learner is listed at most (limit - speech claims in the last 24 hours) words.
  INSERT INTO vocab_words (user_id, phrase, origin, created_at)
  SELECT cap, 'cap phrase ' || i, 'typed', '2000-01-01'::timestamptz + i * interval '1 second'
  FROM generate_series(1, 3) i;
  cap_words := ARRAY(SELECT id FROM vocab_words WHERE user_id = cap ORDER BY created_at);
  INSERT INTO vocab_ai_claims (user_id, kind, claimed_at)
  SELECT cap, 'speech', now() - interval '1 hour' FROM generate_series(1, vocab_ai_daily_limit() - 2);
  INSERT INTO vocab_ai_claims (user_id, kind, claimed_at)
  SELECT cap, 'speech', now() - interval '25 hours' FROM generate_series(1, 10);
  INSERT INTO vocab_ai_claims (user_id, kind, claimed_at)
  SELECT cap, 'translation', now() - interval '1 hour' FROM generate_series(1, vocab_ai_daily_limit());
  ids := ARRAY(SELECT * FROM vocab_pending_audio(500));
  PERFORM pg_temp.check_eq('cap: a learner 2 under the cap has 2 of 3 words listed [positive control]',
    (SELECT count(*) FROM unnest(ids) x WHERE x = ANY (cap_words))::text, '2');
  PERFORM pg_temp.check_eq('cap: ... the 2 oldest',
    (cap_words[1] = ANY (ids) AND cap_words[2] = ANY (ids) AND NOT cap_words[3] = ANY (ids))::text, 'true');
  INSERT INTO vocab_ai_claims (user_id, kind, claimed_at)
  SELECT cap, 'speech', now() - interval '1 hour' FROM generate_series(1, 2);
  ids := ARRAY(SELECT * FROM vocab_pending_audio(500));
  PERFORM pg_temp.check_eq('cap: a learner at the cap has none listed',
    (SELECT count(*) FROM unnest(ids) x WHERE x = ANY (cap_words))::text, '0');
  PERFORM pg_temp.check_eq('cap: another learner is still listed [positive control]', (w_edit = ANY (ids))::text, 'true');
  DELETE FROM vocab_ai_claims WHERE user_id = cap AND kind = 'speech' AND claimed_at > now() - interval '24 hours';
  ids := ARRAY(SELECT * FROM vocab_pending_audio(500));
  PERFORM pg_temp.check_eq('cap: claims older than 24 hours and translation claims do not count',
    (SELECT count(*) FROM unnest(ids) x WHERE x = ANY (cap_words))::text, '3');

  -- A changed phrase resets the attempts (the re-emitted trigger), through the learner's own edit.
  UPDATE vocab_words SET speech_attempts = 2 WHERE id = w_edit;
  UPDATE vocab_words SET audio_key = 'private/' || gen_random_uuid() || '.mp3' WHERE id = w_edit;
  r := pg_temp.as_role('authenticated', a, format('SELECT public.vocab_edit(%L::uuid, %L, NULL, NULL)::text', w_edit, 'give in'));
  PERFORM pg_temp.check_eq('edit: vocab_edit answers ok [positive control]', ((r::jsonb)->>'ok'), 'true');
  PERFORM pg_temp.check_eq('edit: a changed phrase clears the clip and resets speech_attempts',
    pg_temp.key(w_edit) || '/' || (SELECT speech_attempts FROM vocab_words WHERE id = w_edit), '-/0');
  UPDATE vocab_words SET speech_attempts = 2 WHERE id = w_edit;
  r := pg_temp.as_role('authenticated', a, format('SELECT public.vocab_edit(%L::uuid, %L, NULL, %L)::text', w_edit, 'give in', 'a note'));
  PERFORM pg_temp.check_eq('edit: a note-only edit keeps the attempts', (SELECT speech_attempts FROM vocab_words WHERE id = w_edit)::text, '2');

  -- ── 7. Orphans ────────────────────────────────────────────────────────
  names := ARRAY(SELECT * FROM vocab_orphan_audio(100));
  PERFORM pg_temp.check_eq('orphans: the old unreferenced private object is listed [positive control]', (p_orphan = ANY (names))::text, 'true');
  PERFORM pg_temp.check_eq('orphans: of the 4 seeded objects only that one (not p1, referenced; not the young one; not shared)',
    (SELECT count(*) FROM unnest(names) n WHERE n IN (p1, p_orphan, p_young, 'shared/' || repeat('0', 64) || '.mp3'))::text, '1');
  DELETE FROM vocab_words WHERE id = w_typed;
  PERFORM pg_temp.check_eq('orphans: deleting the word makes its old private clip an orphan',
    (p1 = ANY (ARRAY(SELECT * FROM vocab_orphan_audio(100))))::text, 'true');

  -- ── 8. Service role only ──────────────────────────────────────────────
  PERFORM pg_temp.check_eq('grants: a learner cannot fill',
    pg_temp.as_role('authenticated', a, format('SELECT public.vocab_fill_audio(%L::uuid, NULL, %L, %L, %L, 1)::text', w_fix, 'figure out', voice, p2)), 'ERR:42501');
  PERFORM pg_temp.check_eq('grants: a learner cannot read vocab_audio_for',
    pg_temp.as_role('authenticated', a, format('SELECT public.vocab_audio_for(%L, %L)', 'run', voice)), 'ERR:42501');
  PERFORM pg_temp.check_eq('grants: a learner cannot list pending words',
    pg_temp.as_role('authenticated', a, 'SELECT count(*)::text FROM public.vocab_pending_audio(10)'), 'ERR:42501');
  PERFORM pg_temp.check_eq('grants: a learner cannot list orphans',
    pg_temp.as_role('authenticated', a, 'SELECT count(*)::text FROM public.vocab_orphan_audio(10)'), 'ERR:42501');
  PERFORM pg_temp.check_eq('grants: anon cannot fill',
    pg_temp.as_role('anon', NULL, format('SELECT public.vocab_fill_audio(%L::uuid, NULL, %L, %L, %L, 1)::text', w_fix, 'figure out', voice, p2)), 'ERR:42501');
  PERFORM pg_temp.check_eq('grants: the service role lists pending words [positive control]',
    (pg_temp.as_role('service_role', NULL, 'SELECT count(*)::text FROM public.vocab_pending_audio(10)') NOT LIKE 'ERR:%')::text, 'true');
  PERFORM pg_temp.check_eq('grants: a learner still reads their own word''s audio_key (RLS, for the delete paths)',
    pg_temp.as_role('authenticated', a, format('SELECT audio_key FROM vocab_words WHERE id = %L', w_fix)), p2);
  PERFORM pg_temp.check_eq('grants: another learner does not',
    COALESCE(pg_temp.as_role('authenticated', b, format('SELECT audio_key FROM vocab_words WHERE id = %L', w_fix)), 'NULL'), 'NULL');

  RAISE NOTICE 'PASS-144 PASS: 144 full protocol, % cells', (SELECT cells FROM pg_temp.tally);
END;
$$;

ROLLBACK;
