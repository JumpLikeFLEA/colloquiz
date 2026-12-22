-- ============================================================
-- supabase/verify/143_vocab_meaning_example.sql — VOC-013 (#435)
--
-- Full protocol for migration 143. NOT a migration: run after 143 is applied, as postgres. Seeds
-- its own data and ROLLS BACK. A failed assertion aborts with "PASS-143 FAIL: ...". Every denial
-- has a positive control beside it.
--
-- Two parity blocks (the 136 "parity, proved once" pattern), read by lib tests:
--   "extras cases"             vocab_meaning_error / vocab_example_error; lib/vocabulary/extras.test.ts
--   "course word extras cases" replace_course_words; lib/courseWords/words.test.ts
-- ============================================================
BEGIN;

CREATE TEMP TABLE tally (cells INTEGER NOT NULL);
INSERT INTO tally VALUES (0);

-- One value as JSON ({"meaning": ...} or {"example": ..., "phrase": ..., "context": ...}) and the
-- error its function returns (NULL = stored). "phrase" is the word's phrase_key.
CREATE TEMP TABLE extras_cases (element TEXT, want TEXT);
INSERT INTO extras_cases (element, want) VALUES
-- extras cases: begin
  ('{"meaning":"extremely happy"}', NULL),
  ('{"meaning":"  very   happy  "}', NULL),
  ('{"meaning":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}', NULL),
  ('{"meaning":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}', 'too_long'),
  ('{"meaning":"   "}', 'empty'),
  ('{"meaning":null}', 'empty'),
  ('{"meaning":"one\ntwo"}', 'empty'),
  ('{"example":"I run every morning.","phrase":"run","context":"I run every day."}', NULL),
  ('{"example":"Run, Forest!","phrase":"run","context":null}', NULL),
  ('{"example":"She runs fast.","phrase":"run","context":null}', 'phrase_missing'),
  ('{"example":"A rerun again.","phrase":"run","context":null}', 'phrase_missing'),
  ('{"example":"Don''t run''s here.","phrase":"run","context":null}', 'phrase_missing'),
  ('{"example":"I didn’t catch that, sorry.","phrase":"didn''t catch that","context":null}', NULL),
  ('{"example":"We should hang  out soon.","phrase":"hang out","context":null}', NULL),
  ('{"example":"Turn the light (on) now.","phrase":"(on)","context":null}', NULL),
  ('{"example":"I  run every day. ","phrase":"run","context":"I run every day."}', 'same_sentence'),
  ('{"example":"I xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx run fast.","phrase":"run","context":null}', NULL),
  ('{"example":"I xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx run fast.","phrase":"run","context":null}', 'too_long'),
  ('{"example":"","phrase":"run","context":null}', 'empty'),
  ('{"example":"I run.\nYou run.","phrase":"run","context":null}', 'empty')
-- extras cases: end
;

-- One list element (JSON) and the error replace_course_words returns for it alone (NULL = ok).
CREATE TEMP TABLE cw_cases (element TEXT, want TEXT);
INSERT INTO cw_cases (element, want) VALUES
-- course word extras cases: begin
  ('{"phrase":"run","translation":"бежать","meaning":"to move fast on foot","example":"I run every day."}', NULL),
  ('{"phrase":"run","translation":"бежать","meaning":null,"example":null}', NULL),
  ('{"phrase":"run","translation":"бежать","meaning":"   ","example":"  "}', NULL),
  ('{"phrase":"run","translation":"бежать","example":"She ran home."}', NULL),
  ('{"phrase":"run","translation":"бежать","meaning":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}', NULL),
  ('{"phrase":"run","translation":"бежать","meaning":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}', 'meaning_too_long'),
  ('{"phrase":"run","translation":"бежать","example":"I xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx run fast."}', 'example_too_long'),
  ('{"phrase":"run","translation":"бежать","meaning":5}', 'invalid_shape'),
  ('{"phrase":"run","translation":"бежать","example":["x"]}', 'invalid_shape'),
  ('{"phrase":"run","translation":"бежать","meanings":"x"}', 'invalid_shape')
-- course word extras cases: end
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
    RAISE EXCEPTION 'PASS-143 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

-- A service-role call's JSON, or {ok:false, error:'ERR:<sqlstate>'}.
CREATE FUNCTION pg_temp.svc(p_sql TEXT)
RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE t TEXT := pg_temp.as_role('service_role', NULL, p_sql);
BEGIN
  IF t LIKE 'ERR:%' THEN RETURN jsonb_build_object('ok', false, 'error', t); END IF;
  RETURN t::jsonb;
END;
$$;

CREATE FUNCTION pg_temp.res(p JSONB)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT CASE WHEN p->>'ok' = 'true' THEN 'ok' ELSE p->>'error' END
$$;

CREATE FUNCTION pg_temp.claim(p_word UUID, p_kind TEXT)
RETURNS JSONB LANGUAGE sql AS $$
  SELECT pg_temp.svc(format('SELECT public.vocab_claim(%L::uuid, %L)::text', p_word, p_kind))
$$;

-- A word's "meaning(source)|example(source)|extra_attempts".
CREATE FUNCTION pg_temp.wx(p_word UUID)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT COALESCE(meaning, '-') || '(' || COALESCE(meaning_source, '-') || ')|'
      || COALESCE(example, '-') || '(' || COALESCE(example_source, '-') || ')|' || extra_attempts
  FROM vocab_words WHERE id = p_word
$$;

-- A course word's "translation|meaning|example" or 'none'.
CREATE FUNCTION pg_temp.cw(p_course UUID, p_key TEXT)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT COALESCE((SELECT COALESCE(translation, '∅') || '|' || COALESCE(meaning, '-') || '|' || COALESCE(example, '-')
                   FROM course_words WHERE course_id = p_course AND phrase_key = p_key), 'none')
$$;

DO $$
DECLARE
  a   UUID := gen_random_uuid();  -- a learner
  b   UUID := gen_random_uuid();  -- a learner at the daily cap
  ed  UUID := gen_random_uuid();  -- editor of crs, active seat
  oth UUID := gen_random_uuid();  -- active seat, not an editor of crs
  crs UUID; l1 UUID;
  w_list UUID; w_cache UUID; w_both UUID; w_typed UUID; w_own UUID; w_imp UUID; w_ru UUID; w_none UUID;
  w_rule UUID; w_b UUID; w_late UUID; w_ai UUID;
  r JSONB; c1 BIGINT; ids UUID[]; n INTEGER;
  c RECORD;
  doc JSONB := '[{"id":"t1","kind":"theory","type":"paragraph"}]';
  sent TEXT := 'I run every day.';
BEGIN
  INSERT INTO auth.users (id, aud, role, email)
  SELECT u, 'authenticated', 'authenticated', 'v143-' || u || '@verify.test'
  FROM unnest(ARRAY[a, b, ed, oth]) u;

  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url, listed)
  VALUES ('v143-a', 'Course A', 'A2', 'published', 'self_paced', 's', 'c', true) RETURNING id INTO crs;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (crs, 1, 'L1', 'l1', 'anyone') RETURNING id INTO l1;
  INSERT INTO lesson_versions (lesson_id, document, source) VALUES (l1, doc, 'editor');
  UPDATE lessons l SET published_version_id = v.id FROM lesson_versions v WHERE v.lesson_id = l.id AND l.id = l1;
  INSERT INTO course_editors (course_id, user_id, granted_by) VALUES (crs, ed, ed);
  INSERT INTO author_seats (user_id, kind, public_name, expires_at, granted_by) VALUES
    (ed, 'teacher', 'Ed', NULL, ed), (oth, 'teacher', 'Oth', NULL, oth);

  PERFORM pg_temp.check_eq('seed: users/courses/editors/seats',
    (SELECT count(*) FROM auth.users WHERE email LIKE 'v143-%@verify.test')::text || '/' ||
    (SELECT count(*) FROM courses WHERE slug LIKE 'v143-%')::text || '/' ||
    (SELECT count(*) FROM course_editors WHERE course_id = crs)::text || '/' ||
    (SELECT count(*) FROM author_seats WHERE user_id IN (ed, oth))::text, '4/1/1/2');

  -- ── 1. The limits ─────────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('limits: functions', vocab_meaning_max() || '/' || vocab_example_max(), '60/120');
  FOR c IN SELECT t.name, t.col FROM (VALUES ('vocab_words', 'meaning'), ('vocab_words', 'example'),
             ('vocab_translations', 'meaning'), ('vocab_translations', 'example'),
             ('course_words', 'meaning'), ('course_words', 'example')) t(name, col) LOOP
    PERFORM pg_temp.check_eq('limits: ' || c.name || '.' || c.col || ' CHECK carries the function''s number',
      (SELECT count(*) FROM pg_constraint k
       WHERE k.conrelid = c.name::regclass AND k.contype = 'c'
         -- Postgres stores BETWEEN 1 AND n as >= 1 AND <= n.
         AND pg_get_constraintdef(k.oid) LIKE '%char_length(' || c.col || ') <= '
             || CASE c.col WHEN 'meaning' THEN vocab_meaning_max() ELSE vocab_example_max() END || ')%')::text, '1');
  END LOOP;

  -- ── 2. The parity cases ───────────────────────────────────────────────
  SELECT count(*) INTO n FROM extras_cases;
  PERFORM pg_temp.check_eq('extras cases: rows', n::text, '20');
  FOR c IN SELECT element, want FROM extras_cases LOOP
    PERFORM pg_temp.check_eq('extras case ' || c.element,
      CASE WHEN c.element::jsonb ? 'meaning' THEN vocab_meaning_error(c.element::jsonb ->> 'meaning')
           ELSE vocab_example_error(c.element::jsonb ->> 'example', c.element::jsonb ->> 'phrase', c.element::jsonb ->> 'context') END,
      c.want);
  END LOOP;

  SELECT count(*) INTO n FROM cw_cases;
  PERFORM pg_temp.check_eq('course word extras cases: rows', n::text, '10');
  FOR c IN SELECT element, want FROM cw_cases LOOP
    r := pg_temp.svc(format('SELECT public.replace_course_words(%L::uuid, %L::jsonb, false, true)::text', crs, '[' || c.element || ']'));
    PERFORM pg_temp.check_eq('course word case ' || c.element,
      CASE WHEN r->>'ok' = 'true' THEN NULL ELSE r->>'error' END, c.want);
  END LOOP;

  -- ── 3. Who may call ───────────────────────────────────────────────────
  INSERT INTO vocab_words (user_id, phrase, origin, translation, translation_source)
  VALUES (a, 'figure out', 'typed', 'разобраться', 'ai') RETURNING id INTO w_typed;
  PERFORM pg_temp.check_eq('anon: vocab_claim extras denied',
    pg_temp.as_role('anon', NULL, format('SELECT public.vocab_claim(%L::uuid, ''extras'')::text', w_typed)), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner: vocab_claim extras on their own word denied',
    pg_temp.as_role('authenticated', a, format('SELECT public.vocab_claim(%L::uuid, ''extras'')::text', w_typed)), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner: vocab_fill_extras denied',
    pg_temp.as_role('authenticated', a, format('SELECT public.vocab_fill_extras(%L::uuid, 1, ''figure out'', ''m'', ''e'', ''x'')::text', w_typed)), 'ERR:42501');
  PERFORM pg_temp.check_eq('anon: vocab_fill_extras denied',
    pg_temp.as_role('anon', NULL, format('SELECT public.vocab_fill_extras(%L::uuid, 1, ''figure out'', ''m'', ''e'', ''x'')::text', w_typed)), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner: vocab_fill_translation (7 args) denied',
    pg_temp.as_role('authenticated', a, format('SELECT public.vocab_fill_translation(%L::uuid, 1, ''x'', ''x'', ''m'', ''m'', ''e'')::text', w_typed)), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner: vocab_pending_extras denied',
    pg_temp.as_role('authenticated', a, 'SELECT count(*)::text FROM public.vocab_pending_extras(10)'), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner: vocab_extras_from_lists denied',
    pg_temp.as_role('authenticated', a, 'SELECT public.vocab_extras_from_lists(10)::text'), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner: vocab_meaning_error / vocab_example_error denied',
    pg_temp.as_role('authenticated', a, 'SELECT public.vocab_meaning_error(''x'')') || '/' ||
    pg_temp.as_role('authenticated', a, 'SELECT public.vocab_example_error(''x'', ''x'', NULL)'), 'ERR:42501/ERR:42501');
  PERFORM pg_temp.check_eq('learner: UPDATE of their own word''s meaning denied (no new write path)',
    pg_temp.as_role('authenticated', a, format('UPDATE public.vocab_words SET meaning = ''x'', meaning_source = ''learner'' WHERE id = %L RETURNING 1', w_typed)), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner: reads their own word''s meaning and example [positive control]',
    pg_temp.as_role('authenticated', a, format('SELECT COALESCE(meaning, ''-'') || ''/'' || COALESCE(example, ''-'') FROM public.vocab_words WHERE id = %L', w_typed)), '-/-');
  PERFORM pg_temp.check_eq('another learner: reads no meaning of a''s word',
    COALESCE(pg_temp.as_role('authenticated', b, format('SELECT meaning FROM public.vocab_words WHERE id = %L', w_typed)), 'no row'), 'no row');
  PERFORM pg_temp.check_eq('service_role: vocab_pending_extras and vocab_extras_from_lists run [positive control]',
    (pg_temp.as_role('service_role', NULL, 'SELECT count(*)::text FROM public.vocab_pending_extras(10)') NOT LIKE 'ERR:%')::text || '/' ||
    (pg_temp.as_role('service_role', NULL, 'SELECT public.vocab_extras_from_lists(10)::text') NOT LIKE 'ERR:%')::text, 'true/true');

  -- ── 4. On save: the list wins, then the cache ─────────────────────────
  PERFORM pg_temp.svc(format('SELECT public.replace_course_words(%L::uuid, %L::jsonb)::text', crs,
    '[{"phrase":"break the ice","translation":"растопить лёд","meaning":"to make people relax","example":"A joke can break the ice."},
      {"phrase":"run","translation":"бежать","meaning":"to move fast on foot"},
      {"phrase":"hang out","translation":"тусоваться"}]'));
  PERFORM pg_temp.check_eq('list: written with meaning and example', pg_temp.cw(crs, 'break the ice'),
    'растопить лёд|to make people relax|A joke can break the ice.');
  PERFORM pg_temp.check_eq('list: re-import of the same file is unchanged',
    (pg_temp.svc(format('SELECT public.replace_course_words(%L::uuid, %L::jsonb)::text', crs,
      '[{"phrase":"break the ice","translation":"растопить лёд","meaning":"to make people relax","example":"A joke can break the ice."},
        {"phrase":"run","translation":"бежать","meaning":"to move fast on foot"},
        {"phrase":"hang out","translation":"тусоваться"}]')))->>'unchanged', '3');
  INSERT INTO vocab_translations (phrase_key, lesson_id, sentence_hash, translation, model, meaning, example)
  VALUES ('run', l1, _vocab_sentence_hash(sent), 'бегать', 'm', 'cache meaning', 'Cache: run home.');

  INSERT INTO vocab_words (user_id, phrase, origin, translation, translation_source, course_id, lesson_id, context)
  VALUES (a, 'break the ice', 'lesson_text', 'растопить лёд', 'author', crs, l1, 'Let us break the ice.') RETURNING id INTO w_list;
  PERFORM pg_temp.check_eq('save: both from the list', pg_temp.wx(w_list), 'to make people relax(author)|A joke can break the ice.(author)|0');
  INSERT INTO vocab_words (user_id, phrase, origin, translation, translation_source, course_id, lesson_id, context)
  VALUES (a, 'run', 'lesson_text', 'бежать', 'author', crs, l1, sent) RETURNING id INTO w_both;
  PERFORM pg_temp.check_eq('save: meaning from the list, example from the cache (field by field, list first)',
    pg_temp.wx(w_both), 'to move fast on foot(author)|Cache: run home.(ai)|0');
  INSERT INTO vocab_words (user_id, phrase, origin, lesson_id, context)
  VALUES (b, 'run', 'lesson_text', l1, sent) RETURNING id INTO w_cache;
  PERFORM pg_temp.check_eq('save: no course, both from the cache', pg_temp.wx(w_cache), 'cache meaning(ai)|Cache: run home.(ai)|0');
  INSERT INTO vocab_words (user_id, phrase, origin, course_id) VALUES (b, 'hang out', 'typed', crs) RETURNING id INTO w_none;
  PERFORM pg_temp.check_eq('save: a list entry without them, typed: none', pg_temp.wx(w_none), '-(-)|-(-)|0');
  UPDATE course_words SET deleted_at = now(), edited_at = now() WHERE course_id = crs AND phrase_key = 'break the ice';
  INSERT INTO vocab_words (user_id, phrase, origin, course_id) VALUES (b, 'break the ice', 'typed', crs) RETURNING id INTO w_late;
  PERFORM pg_temp.check_eq('save: a deleted list word gives nothing', pg_temp.wx(w_late), '-(-)|-(-)|0');
  UPDATE course_words SET deleted_at = NULL WHERE course_id = crs AND phrase_key = 'break the ice';

  -- ── 5. A changed phrase ───────────────────────────────────────────────
  UPDATE vocab_words SET extra_attempts = 2 WHERE id = w_both;
  PERFORM pg_temp.check_eq('edit: vocab_edit to a new phrase runs [positive control]',
    pg_temp.res(pg_temp.as_role('authenticated', a, format('SELECT public.vocab_edit(%L::uuid, ''walk'', NULL, NULL)::text', w_both))::jsonb), 'ok');
  PERFORM pg_temp.check_eq('edit: a new phrase clears author and ai extras and the attempts', pg_temp.wx(w_both), '-(-)|-(-)|0');
  INSERT INTO vocab_words (user_id, phrase, origin, translation, translation_source, meaning, meaning_source, example, example_source, extra_attempts)
  VALUES (a, 'get rid of', 'typed', 'избавиться', 'learner', 'own meaning', 'learner', 'I get rid of it.', 'ai', 3) RETURNING id INTO w_own;
  PERFORM pg_temp.as_role('authenticated', a, format('SELECT public.vocab_edit(%L::uuid, ''get rid of it'', NULL, NULL)::text', w_own));
  PERFORM pg_temp.check_eq('edit: a learner''s meaning survives, an ai example goes', pg_temp.wx(w_own), 'own meaning(learner)|-(-)|0');
  PERFORM pg_temp.as_role('authenticated', a, format('SELECT public.vocab_edit(%L::uuid, ''get rid of it'', ''избавиться от'', NULL)::text', w_own));
  PERFORM pg_temp.check_eq('edit: the same phrase with a new translation keeps everything', pg_temp.wx(w_own), 'own meaning(learner)|-(-)|0');

  -- ── 6. The extras claim ───────────────────────────────────────────────
  INSERT INTO vocab_words (user_id, phrase, origin, source_entry_id, translation, translation_source)
  VALUES (a, 'make ends meet', 'import', gen_random_uuid(), 'сводить концы', 'author') RETURNING id INTO w_imp;
  INSERT INTO vocab_words (user_id, phrase, origin) VALUES (a, 'qwrtx', 'typed') RETURNING id INTO w_rule;
  PERFORM pg_temp.check_eq('claim extras: unknown word', pg_temp.res(pg_temp.claim(gen_random_uuid(), 'extras')), 'not_found');
  PERFORM pg_temp.check_eq('claim extras: no translation yet', pg_temp.res(pg_temp.claim(w_rule, 'extras')), 'not_needed');
  PERFORM pg_temp.check_eq('claim extras: a meaning already there', pg_temp.res(pg_temp.claim(w_list, 'extras')), 'not_needed');
  PERFORM pg_temp.check_eq('claim extras: an imported own note', pg_temp.res(pg_temp.claim(w_imp, 'extras')), 'not_needed');
  UPDATE vocab_words SET extra_attempts = 3 WHERE id = w_none;
  UPDATE vocab_words SET translation = 'тусоваться', translation_source = 'author' WHERE id = w_none;
  PERFORM pg_temp.check_eq('claim extras: three failed calls', pg_temp.res(pg_temp.claim(w_none, 'extras')), 'not_needed');
  r := pg_temp.claim(w_typed, 'extras');
  PERFORM pg_temp.check_eq('claim extras: ok, with the translation and its source [positive control]',
    pg_temp.res(r) || '/' || (r->>'translation') || '/' || (r->>'translation_source') || '/' || (r->>'phrase_key'), 'ok/разобраться/ai/figure out');
  c1 := (r->>'claim_id')::bigint;
  PERFORM pg_temp.check_eq('claim extras: a second one is in flight', pg_temp.res(pg_temp.claim(w_typed, 'extras')), 'in_flight');
  PERFORM pg_temp.check_eq('claim translation: still not_needed for a translated word (138 unchanged)',
    pg_temp.res(pg_temp.claim(w_typed, 'translation')), 'not_needed');
  INSERT INTO vocab_words (user_id, phrase, origin, translation, translation_source)
  VALUES (a, 'set up', 'typed', 'настроить', 'learner') RETURNING id INTO w_ai;
  r := pg_temp.claim(w_ai, 'extras');
  PERFORM pg_temp.check_eq('claim extras: a learner''s own translation comes back with source learner',
    pg_temp.res(r) || '/' || (r->>'translation_source'), 'ok/learner');
  PERFORM pg_temp.check_eq('claim extras: a word with a learner''s meaning is not_needed',
    pg_temp.res(pg_temp.claim(w_own, 'extras')), 'not_needed');

  -- One cap for both kinds: b holds 49 translation claims and 1 extras claim in the last 24 hours.
  INSERT INTO vocab_words (user_id, phrase, origin, translation, translation_source) VALUES (b, 'give up', 'typed', 'сдаться', 'ai') RETURNING id INTO w_b;
  INSERT INTO vocab_ai_claims (user_id, kind, claimed_at) SELECT b, 'translation', now() - interval '1 hour' FROM generate_series(1, 49);
  INSERT INTO vocab_ai_claims (user_id, kind, claimed_at) VALUES (b, 'extras', now() - interval '30 minutes');
  PERFORM pg_temp.check_eq('cap: 49 translation + 1 extras -> extras refused', pg_temp.res(pg_temp.claim(w_b, 'extras')), 'daily_cap');
  PERFORM pg_temp.check_eq('cap: and a translation claim refused too', pg_temp.res(pg_temp.claim(w_late, 'translation')), 'daily_cap');
  DELETE FROM vocab_ai_claims WHERE user_id = b AND kind = 'extras';
  PERFORM pg_temp.check_eq('cap: at 49 an extras claim passes [positive control]', pg_temp.res(pg_temp.claim(w_b, 'extras')), 'ok');
  PERFORM pg_temp.check_eq('cap: speech is its own count [positive control]', pg_temp.res(pg_temp.claim(w_b, 'speech')), 'ok');

  -- ── 7. The extras fill ────────────────────────────────────────────────
  r := pg_temp.svc(format('SELECT public.vocab_fill_extras(%L::uuid, %s, ''figure out'', NULL, NULL, NULL)::text', w_typed, c1));
  PERFORM pg_temp.check_eq('fill extras: no answer gives the claim back, attempts +1',
    (r->>'released') || '/' || pg_temp.wx(w_typed) || '/' || (SELECT count(*) FROM vocab_ai_claims WHERE id = c1)::text, 'true/-(-)|-(-)|1/0');
  r := pg_temp.claim(w_typed, 'extras'); c1 := (r->>'claim_id')::bigint;
  r := pg_temp.svc(format('SELECT public.vocab_fill_extras(%L::uuid, %s, ''other key'', ''x'', ''x'', ''m'')::text', w_typed, c1));
  PERFORM pg_temp.check_eq('fill extras: a changed phrase writes nothing', pg_temp.wx(w_typed), '-(-)|-(-)|1');
  r := pg_temp.svc(format('SELECT public.vocab_fill_extras(%L::uuid, %s, ''figure out'', %L, %L, ''m'')::text', w_typed, c1,
    'to understand something', 'I figured it out.'));
  PERFORM pg_temp.check_eq('fill extras: an inflected example is dropped, the meaning kept, attempts 3',
    (r->>'meaning') || '/' || (r->>'example') || '/' || pg_temp.wx(w_typed), 'true/false/to understand something(ai)|-(-)|3');
  PERFORM pg_temp.check_eq('fill extras: claim stands (paid)', (SELECT count(*) FROM vocab_ai_claims WHERE id = c1)::text, '1');
  r := pg_temp.svc(format('SELECT public.vocab_fill_extras(%L::uuid, %s, ''figure out'', %L, %L, ''m'')::text', w_typed, c1,
    'something else', 'Can you figure out the answer?'));
  PERFORM pg_temp.check_eq('fill extras: a meaning already there is never overwritten; the empty example is filled',
    pg_temp.wx(w_typed), 'to understand something(ai)|Can you figure out the answer?(ai)|3');
  r := pg_temp.svc(format('SELECT public.vocab_fill_extras(%L::uuid, %s, ''figure out'', %L, %L, ''m'')::text', w_typed, c1,
    'again', 'Figure out it again.'));
  PERFORM pg_temp.check_eq('fill extras: re-running changes nothing', (r->>'meaning') || '/' || (r->>'example') || '/' || pg_temp.wx(w_typed),
    'false/false/to understand something(ai)|Can you figure out the answer?(ai)|3');
  r := pg_temp.svc(format('SELECT public.vocab_fill_extras(%L::uuid, 1, ''x'', ''a'', ''b'', ''m'')::text', gen_random_uuid()));
  PERFORM pg_temp.check_eq('fill extras: an unknown word is a no-op', pg_temp.res(r) || '/' || (r->>'meaning'), 'ok/false');
  r := pg_temp.svc(format('SELECT public.vocab_fill_extras(%L::uuid, 1, ''figure out'', %L, NULL, ''m'')::text', w_typed,
    'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'));
  PERFORM pg_temp.check_eq('fill extras: a 61-character meaning is dropped, never truncated (no error)', pg_temp.res(r) || '/' || (r->>'meaning'), 'ok/false');

  -- The cache gets them only while its row holds the word's translation.
  INSERT INTO vocab_words (user_id, phrase, origin, lesson_id, context, translation, translation_source)
  VALUES (a, 'every day', 'lesson_text', l1, sent, 'каждый день', 'ai') RETURNING id INTO w_ai;
  INSERT INTO vocab_translations (phrase_key, lesson_id, sentence_hash, translation, model)
  VALUES ('every day', l1, _vocab_sentence_hash(sent), 'каждый день', 'm');
  r := pg_temp.claim(w_ai, 'extras');
  PERFORM pg_temp.svc(format('SELECT public.vocab_fill_extras(%L::uuid, %s, ''every day'', ''daily'', ''I read every day.'', ''m'')::text', w_ai, r->>'claim_id'));
  PERFORM pg_temp.check_eq('fill extras: the matching cache row gains them',
    (SELECT meaning || '|' || example FROM vocab_translations WHERE phrase_key = 'every day' AND lesson_id = l1), 'daily|I read every day.');
  PERFORM pg_temp.check_eq('fill extras: the saved sentence as the example would have been dropped',
    vocab_example_error('I run every day.', 'every day', sent), 'same_sentence');

  -- ── 8. The translation fill, both signatures ──────────────────────────
  PERFORM pg_temp.check_eq('fill translation: the old five-argument signature is gone, one remains',
    (SELECT count(*) FROM pg_proc WHERE proname = 'vocab_fill_translation')::text, '1');
  INSERT INTO vocab_words (user_id, phrase, origin) VALUES (a, 'pick up', 'typed') RETURNING id INTO w_late;
  r := pg_temp.claim(w_late, 'translation');
  r := pg_temp.svc(format('SELECT public.vocab_fill_translation(p_word => %L::uuid, p_claim => %s, p_phrase_key => ''pick up'', p_translation => ''забрать'', p_model => ''m'')::text', w_late, r->>'claim_id'));
  PERFORM pg_temp.check_eq('fill translation: a five-argument named call still binds [positive control]',
    (r->>'filled') || '/' || (SELECT translation FROM vocab_words WHERE id = w_late) || '/' || pg_temp.wx(w_late), 'true/забрать/-(-)|-(-)|0');
  INSERT INTO vocab_words (user_id, phrase, origin, lesson_id, context) VALUES (a, 'day', 'lesson_text', l1, sent) RETURNING id INTO w_cache;
  r := pg_temp.claim(w_cache, 'translation');
  r := pg_temp.svc(format('SELECT public.vocab_fill_translation(%L::uuid, %s, ''day'', ''день'', ''m'', %L, %L)::text', w_cache, r->>'claim_id',
    'a period of 24 hours', 'What a long day!'));
  PERFORM pg_temp.check_eq('fill translation: all three, and the cache row with them',
    (r->>'filled') || '/' || (r->>'cached') || '/' || pg_temp.wx(w_cache) || '/' ||
    (SELECT meaning || '|' || example FROM vocab_translations WHERE phrase_key = 'day' AND lesson_id = l1),
    'true/true/a period of 24 hours(ai)|What a long day!(ai)|0/a period of 24 hours|What a long day!');
  INSERT INTO vocab_words (user_id, phrase, origin) VALUES (a, 'look up', 'typed') RETURNING id INTO w_ru;
  r := pg_temp.claim(w_ru, 'translation');
  r := pg_temp.svc(format('SELECT public.vocab_fill_translation(%L::uuid, %s, ''look up'', ''искать'', ''m'', %L, %L)::text', w_ru, r->>'claim_id',
    'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'I looked up the word.'));
  PERFORM pg_temp.check_eq('fill translation: a bad meaning and example are dropped, the translation kept',
    (SELECT translation FROM vocab_words WHERE id = w_ru) || '/' || pg_temp.wx(w_ru), 'искать/-(-)|-(-)|0');

  -- ── 9. The sweep's lists ──────────────────────────────────────────────
  INSERT INTO vocab_words (user_id, phrase, origin, translation, translation_source) VALUES (a, 'привет', 'typed', 'hi', 'learner');
  ids := ARRAY(SELECT x FROM vocab_pending_extras(500) x);
  PERFORM pg_temp.check_eq('pending extras: lists pick up and look up (translated, neither field) [positive control]',
    (w_late = ANY (ids))::text || '/' || (w_ru = ANY (ids))::text, 'true/true');
  PERFORM pg_temp.check_eq('pending extras: never a filled, imported, 3-times-failed or Cyrillic word',
    (w_typed = ANY (ids))::text || '/' || (w_imp = ANY (ids))::text || '/' || (w_none = ANY (ids))::text || '/' ||
    (SELECT count(*) FROM vocab_words v WHERE v.id = ANY (ids) AND v.phrase ~ '[Ѐ-ӿ]')::text, 'false/false/false/0');
  PERFORM pg_temp.check_eq('pending extras: oldest first',
    (SELECT bool_and(ok)::text FROM (SELECT (lag(v.created_at) OVER (ORDER BY o) IS NULL OR lag(v.created_at) OVER (ORDER BY o) <= v.created_at) AS ok
     FROM unnest(ids) WITH ORDINALITY u(id, o) JOIN vocab_words v ON v.id = u.id) s), 'true');

  -- A list value that arrived later: copied over an ai one, never over a learner's.
  UPDATE vocab_words SET course_id = crs WHERE id IN (w_late, w_own, w_typed);
  PERFORM pg_temp.svc(format('SELECT public.replace_course_words(%L::uuid, %L::jsonb)::text', crs,
    '[{"phrase":"pick up","translation":"забрать","meaning":"to collect someone"},
      {"phrase":"get rid of it","translation":"избавиться","meaning":"list meaning","example":"Get rid of it now."},
      {"phrase":"figure out","translation":"разобраться","meaning":"to find the answer"}]'));
  ids := ARRAY(SELECT x FROM vocab_pending_extras(500) x);
  PERFORM pg_temp.check_eq('pending extras: a word whose list now has a value is left to the copy',
    (w_late = ANY (ids))::text, 'false');
  n := (pg_temp.svc('SELECT to_jsonb(public.vocab_extras_from_lists(100))::text'))::text::int;
  -- The fourth: b's "break the ice", saved while its list word was deleted (section 4), now restored.
  PERFORM pg_temp.check_eq('from lists: four words changed', n::text, '4');
  PERFORM pg_temp.check_eq('from lists: a word saved while its list entry was deleted gets the restored values',
    (SELECT meaning || '|' || meaning_source FROM vocab_words WHERE user_id = b AND phrase_key = 'break the ice'), 'to make people relax|author');
  PERFORM pg_temp.check_eq('from lists: into empty fields',  pg_temp.wx(w_late), 'to collect someone(author)|-(-)|0');
  PERFORM pg_temp.check_eq('from lists: never over a learner''s meaning; the empty example filled',
    pg_temp.wx(w_own), 'own meaning(learner)|Get rid of it now.(author)|0');
  PERFORM pg_temp.check_eq('from lists: over an ai meaning (the list wins), the ai example kept',
    pg_temp.wx(w_typed), 'to find the answer(author)|Can you figure out the answer?(ai)|3');
  PERFORM pg_temp.check_eq('from lists: re-running changes nothing',
    (pg_temp.svc('SELECT to_jsonb(public.vocab_extras_from_lists(100))::text'))::text, '0');

  -- ── 10. my_vocabulary returns them ────────────────────────────────────
  r := pg_temp.as_role('authenticated', a, 'SELECT public.my_vocabulary()::text')::jsonb;
  PERFORM pg_temp.check_eq('my_vocabulary: a''s word carries meaning, example and sources',
    (SELECT x->>'meaning' || '|' || (x->>'meaning_source') || '|' || (x->>'example') || '|' || (x->>'example_source')
     FROM jsonb_array_elements(r->'words') x WHERE x->>'id' = w_list::text),
    'to make people relax|author|A joke can break the ice.|author');
  PERFORM pg_temp.check_eq('my_vocabulary: b reads none of a''s words',
    (SELECT count(*) FROM jsonb_array_elements((pg_temp.as_role('authenticated', b, 'SELECT public.my_vocabulary()::text')::jsonb)->'words') x
     WHERE (x->>'id')::uuid IN (SELECT id FROM vocab_words WHERE user_id = a))::text, '0');

  -- ── 11. Studio ────────────────────────────────────────────────────────
  r := pg_temp.as_role('authenticated', oth, format('SELECT public.studio_course_word_add(%L::uuid, ''turn up'', ''появиться'', NULL, ''to arrive'', NULL)::text', crs))::jsonb;
  PERFORM pg_temp.check_eq('studio add: another course''s author is refused', pg_temp.res(r), 'forbidden');
  r := pg_temp.as_role('authenticated', ed, format('SELECT public.studio_course_word_add(%L::uuid, ''turn up'', ''появиться'', NULL, ''to arrive'', ''He didn''''t turn up.'')::text', crs))::jsonb;
  PERFORM pg_temp.check_eq('studio add: the editor adds with meaning and example [positive control]',
    pg_temp.res(r) || '/' || (r->'word'->>'meaning') || '/' || (r->'word'->>'example'), 'ok/to arrive/He didn''t turn up.');
  r := pg_temp.as_role('authenticated', ed, format('SELECT public.studio_course_word_add(%L::uuid, ''set off'', NULL, NULL, %L, NULL)::text', crs,
    'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'))::jsonb;
  PERFORM pg_temp.check_eq('studio add: a 61-character meaning refused', pg_temp.res(r), 'meaning_too_long');
  SELECT id INTO w_rule FROM course_words WHERE course_id = crs AND phrase_key = 'turn up';
  r := pg_temp.as_role('authenticated', ed, format('SELECT public.studio_course_word_update(%L::uuid, %L::uuid, ''появиться'', NULL)::text', crs, w_rule))::jsonb;
  PERFORM pg_temp.check_eq('studio update: a four-argument call keeps meaning and example', pg_temp.cw(crs, 'turn up'), 'появиться|to arrive|He didn''t turn up.');
  r := pg_temp.as_role('authenticated', ed, format('SELECT public.studio_course_word_update(%L::uuid, %L::uuid, ''появиться'', NULL, ''to come'', '''')::text', crs, w_rule))::jsonb;
  PERFORM pg_temp.check_eq('studio update: a new meaning, '''' clears the example', pg_temp.cw(crs, 'turn up'), 'появиться|to come|-');
  r := pg_temp.as_role('authenticated', ed, format('SELECT public.studio_course_word_update(%L::uuid, %L::uuid, ''появиться'', NULL, NULL, %L)::text', crs, w_rule,
    'I xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx turn up.'))::jsonb;
  PERFORM pg_temp.check_eq('studio update: a 121-character example refused', pg_temp.res(r), 'example_too_long');
  r := pg_temp.as_role('authenticated', oth, format('SELECT public.studio_course_word_update(%L::uuid, %L::uuid, ''x'', NULL, ''x'', ''x'')::text', crs, w_rule))::jsonb;
  PERFORM pg_temp.check_eq('studio update: another course''s author is refused', pg_temp.res(r), 'forbidden');

  r := pg_temp.as_role('authenticated', ed, format('SELECT public.studio_course_words_import(%L::uuid, %L::jsonb, false)::text', crs,
    '[{"phrase":"turn up","meaning":"to appear"},{"phrase":"set off","translation":"отправиться","example":"We set off at dawn."},
      {"phrase":"run","meaning":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}]'))::jsonb;
  PERFORM pg_temp.check_eq('studio import: added/updated/refused, with the reason',
    (r->>'added') || '/' || (r->>'updated') || '/' || (r->>'refused') || '/' || (r->'refused_rows'->0->>'error'), '1/1/1/meaning_too_long');
  PERFORM pg_temp.check_eq('studio import: a file meaning replaces, an empty translation keeps',
    pg_temp.cw(crs, 'turn up') || ' ; ' || pg_temp.cw(crs, 'set off'), 'появиться|to appear|- ; отправиться|-|We set off at dawn.');
  r := pg_temp.as_role('authenticated', ed, format('SELECT public.studio_course_words_page(%L::uuid, ''set off'')::text', crs))::jsonb;
  PERFORM pg_temp.check_eq('studio page: a row carries meaning and example',
    (r->'rows'->0->>'example') || '/' || COALESCE(r->'rows'->0->>'meaning', 'null'), 'We set off at dawn./null');

  -- ── 12. Nothing left behind by the claims of the rolled-back seed ─────
  PERFORM pg_temp.check_eq('claims: every claim seeded here belongs to a v143 user',
    (SELECT count(*) FROM vocab_ai_claims k WHERE k.word_id IN (SELECT id FROM vocab_words WHERE user_id IN (a, b))
       AND k.user_id NOT IN (a, b))::text, '0');

  RAISE NOTICE 'PASS-143 PASS: 143 full protocol, % cells', (SELECT cells FROM pg_temp.tally);
END;
$$;

ROLLBACK;
