-- ============================================================
-- supabase/verify/139_studio_course_words.sql — AUTH-031 (#423)
--
-- Full protocol for migration 139. NOT a migration: run after 139 is applied, as postgres. Seeds
-- its own data and ROLLS BACK. A failed assertion aborts with "PASS-139 FAIL: ...". Every denial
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
    RAISE EXCEPTION 'PASS-139 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

-- An RPC as p_user ('authenticated'; NULL = anon); its JSON, or {ok:false,error:'ERR:<sqlstate>'}.
CREATE FUNCTION pg_temp.rpc(p_user UUID, p_call TEXT)
RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE t TEXT := pg_temp.as_role(CASE WHEN p_user IS NULL THEN 'anon' ELSE 'authenticated' END, p_user,
  'SELECT (public.' || p_call || ')::text');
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

-- An import's counts as "a/r/u/n/x/t" (added, restored, updated, unchanged, refused, total).
CREATE FUNCTION pg_temp.icounts(p JSONB)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT CASE WHEN p->>'ok' = 'true'
    THEN concat_ws('/', p->>'added', p->>'restored', p->>'updated', p->>'unchanged', p->>'refused', p->>'total')
    ELSE p->>'error' END
$$;

-- A page as "matching|page/pages|all/missing/unchecked|first phrase..last phrase|rows".
CREATE FUNCTION pg_temp.pg(p JSONB)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT CASE WHEN p->>'ok' = 'true' THEN
    concat_ws('|', p->>'matching', (p->>'page') || '/' || (p->>'pages'),
      concat_ws('/', p->'counts'->>'all', p->'counts'->>'missing', p->'counts'->>'unchecked'),
      COALESCE((p->'rows'->0->>'phrase') || '..' || (p->'rows'->-1->>'phrase'), '-'),
      jsonb_array_length(p->'rows')::text)
  ELSE p->>'error' END
$$;

-- One word, read as postgres: "translation[note]checked?deleted?" or 'none'.
CREATE FUNCTION pg_temp.w(p_course UUID, p_key TEXT)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT COALESCE((SELECT COALESCE(translation, '∅') || '[' || COALESCE(note, '') || ']'
                     || CASE WHEN edited_at IS NOT NULL THEN 'C' ELSE 'u' END
                     || CASE WHEN deleted_at IS NOT NULL THEN 'D' ELSE '' END
                   FROM course_words WHERE course_id = p_course AND phrase_key = p_key), 'none')
$$;

CREATE FUNCTION pg_temp.lookup(p_key TEXT, p_course UUID)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT COALESCE((SELECT translation || '/' || source FROM _vocab_lookup(p_key, p_course, NULL, NULL)), 'none')
$$;

CREATE FUNCTION pg_temp.put(p_course UUID, p_json TEXT)
RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE t TEXT := pg_temp.as_role('service_role', NULL,
  format('SELECT public.replace_course_words(%L::uuid, %L::jsonb)::text', p_course, p_json));
BEGIN
  IF t LIKE 'ERR:%' THEN RETURN jsonb_build_object('ok', false, 'error', t); END IF;
  RETURN t::jsonb;
END;
$$;

DO $$
DECLARE
  ed   UUID := gen_random_uuid();  -- editor of crs, active seat
  lap  UUID := gen_random_uuid();  -- editor of crs, lapsed seat
  oth  UUID := gen_random_uuid();  -- active seat, editor of crs2 only
  lrn  UUID := gen_random_uuid();  -- a learner, no seat
  crs  UUID; crs2 UUID;
  r JSONB; wid UUID; wid2 UUID; wother UUID;
  big TEXT;
BEGIN
  INSERT INTO auth.users (id, aud, role, email)
  SELECT u, 'authenticated', 'authenticated', 'v139-' || u || '@verify.test'
  FROM unnest(ARRAY[ed, lap, oth, lrn]) u;

  INSERT INTO courses (slug, title, level, status) VALUES ('v139-a', 'Course A', 'A2', 'draft') RETURNING id INTO crs;
  INSERT INTO courses (slug, title, level, status) VALUES ('v139-b', 'Course B', 'B1', 'draft') RETURNING id INTO crs2;
  INSERT INTO course_editors (course_id, user_id, granted_by) VALUES (crs, ed, ed), (crs, lap, ed), (crs2, oth, oth);
  INSERT INTO author_seats (user_id, kind, public_name, expires_at, granted_by) VALUES
    (ed, 'teacher', 'Ed', NULL, ed),
    (lap, 'teacher', 'Lap', now() - interval '1 day', ed),
    (oth, 'teacher', 'Oth', NULL, oth);

  PERFORM pg_temp.check_eq('seed: users/courses/editors/seats',
    (SELECT count(*) FROM auth.users WHERE email LIKE 'v139-%@verify.test')::text || '/' ||
    (SELECT count(*) FROM courses WHERE slug LIKE 'v139-%')::text || '/' ||
    (SELECT count(*) FROM course_editors WHERE course_id IN (crs, crs2))::text || '/' ||
    (SELECT count(*) FROM author_seats WHERE user_id IN (ed, lap, oth))::text, '4/2/3/3');
  PERFORM pg_temp.check_eq('seed: seats active? ed/lap/oth',
    _studio_can_write(ed)::text || '/' || _studio_can_write(lap)::text || '/' || _studio_can_write(oth)::text, 'true/false/true');

  -- 120 words from a course file (service role): unchecked, all translated.
  SELECT '[' || string_agg(format('{"phrase":"word%s","translation":"слово%s"}', lpad(i::text, 3, '0'), i), ',') || ']'
  INTO big FROM generate_series(1, 120) i;
  PERFORM pg_temp.check_eq('seed: 120 words from the course file', (pg_temp.put(crs, big))->>'added', '120');
  PERFORM pg_temp.put(crs2, '[{"phrase":"other word","translation":"чужое"}]');
  SELECT id INTO wother FROM course_words WHERE course_id = crs2;

  -- ── The read ──────────────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('anon: page denied (no grant)',
    pg_temp.res(pg_temp.rpc(NULL, format('studio_course_words_page(%L)', crs))), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner: page forbidden',
    pg_temp.res(pg_temp.rpc(lrn, format('studio_course_words_page(%L)', crs))), 'forbidden');
  PERFORM pg_temp.check_eq('other course''s editor: page forbidden',
    pg_temp.res(pg_temp.rpc(oth, format('studio_course_words_page(%L)', crs))), 'forbidden');
  PERFORM pg_temp.check_eq('editor: page 1 [control]',
    pg_temp.pg(pg_temp.rpc(ed, format('studio_course_words_page(%L)', crs))), '120|1/3|120/0/120|word001..word050|50');
  PERFORM pg_temp.check_eq('lapsed seat: can still read (0155)',
    pg_temp.pg(pg_temp.rpc(lap, format('studio_course_words_page(%L)', crs))), '120|1/3|120/0/120|word001..word050|50');
  PERFORM pg_temp.check_eq('lapsed seat: can_write false / active seat true',
    ((pg_temp.rpc(lap, format('studio_course_words_page(%L)', crs)))->>'can_write') || '/' ||
    ((pg_temp.rpc(ed, format('studio_course_words_page(%L)', crs)))->>'can_write'), 'false/true');
  PERFORM pg_temp.check_eq('page 3: the last 20',
    pg_temp.pg(pg_temp.rpc(ed, format('studio_course_words_page(%L, NULL, ''all'', 3)', crs))), '120|3/3|120/0/120|word101..word120|20');
  PERFORM pg_temp.check_eq('page 99: clamped to the last',
    pg_temp.pg(pg_temp.rpc(ed, format('studio_course_words_page(%L, NULL, ''all'', 99)', crs))), '120|3/3|120/0/120|word101..word120|20');
  PERFORM pg_temp.check_eq('search a phrase: word11',
    pg_temp.pg(pg_temp.rpc(ed, format('studio_course_words_page(%L, ''WORD11'')', crs))), '10|1/1|120/0/120|word110..word119|10');
  PERFORM pg_temp.check_eq('search a translation: слово120',
    pg_temp.pg(pg_temp.rpc(ed, format('studio_course_words_page(%L, ''  слово120 '')', crs))), '1|1/1|120/0/120|word120..word120|1');
  PERFORM pg_temp.check_eq('search: % is literal',
    pg_temp.pg(pg_temp.rpc(ed, format('studio_course_words_page(%L, ''%%'')', crs))), '0|1/1|120/0/120|-|0');
  PERFORM pg_temp.check_eq('invalid filter',
    pg_temp.res(pg_temp.rpc(ed, format('studio_course_words_page(%L, NULL, ''nope'')', crs))), 'invalid_filter');

  -- ── Add ───────────────────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('anon: add denied (no grant)',
    pg_temp.res(pg_temp.rpc(NULL, format('studio_course_word_add(%L, ''break the ice'', ''x'')', crs))), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner: add forbidden',
    pg_temp.res(pg_temp.rpc(lrn, format('studio_course_word_add(%L, ''break the ice'', ''x'')', crs))), 'forbidden');
  PERFORM pg_temp.check_eq('other course''s editor (active seat): add forbidden',
    pg_temp.res(pg_temp.rpc(oth, format('studio_course_word_add(%L, ''break the ice'', ''x'')', crs))), 'forbidden');
  PERFORM pg_temp.check_eq('lapsed seat: add forbidden',
    pg_temp.res(pg_temp.rpc(lap, format('studio_course_word_add(%L, ''break the ice'', ''x'')', crs))), 'forbidden');
  PERFORM pg_temp.check_eq('lapsed seat: nothing written', pg_temp.w(crs, 'break the ice'), 'none');
  r := pg_temp.rpc(ed, format('studio_course_word_add(%L, ''  Break the ice '', ''растопить лёд'', ''idiom'')', crs));
  PERFORM pg_temp.check_eq('active seat: add ok [control]', pg_temp.res(r) || '/' || (r->'word'->>'checked') || '/' || (r->>'restored'), 'ok/true/false');
  PERFORM pg_temp.check_eq('...stored, checked', pg_temp.w(crs, 'break the ice'), 'растопить лёд[idiom]C');
  PERFORM pg_temp.check_eq('add: duplicate phrase (by key)',
    pg_temp.res(pg_temp.rpc(ed, format('studio_course_word_add(%L, ''BREAK THE ICE'', ''x'')', crs))), 'duplicate');
  PERFORM pg_temp.check_eq('add: the word rule',
    pg_temp.res(pg_temp.rpc(ed, format('studio_course_word_add(%L, ''I would rather not do that'', ''x'')', crs))), 'too_many_words');
  PERFORM pg_temp.check_eq('add: translation too long',
    pg_temp.res(pg_temp.rpc(ed, format('studio_course_word_add(%L, ''run'', %L)', crs, repeat('а', 101)))), 'translation_too_long');
  PERFORM pg_temp.check_eq('add: note too long',
    pg_temp.res(pg_temp.rpc(ed, format('studio_course_word_add(%L, ''run'', ''x'', %L)', crs, repeat('n', 501)))), 'note_too_long');
  PERFORM pg_temp.check_eq('add: 100-char translation ok',
    pg_temp.res(pg_temp.rpc(ed, format('studio_course_word_add(%L, ''sprint'', %L)', crs, repeat('а', 100)))), 'ok');
  PERFORM pg_temp.check_eq('add: no translation (1A)',
    pg_temp.res(pg_temp.rpc(ed, format('studio_course_word_add(%L, ''get rid of'', ''   '')', crs))), 'ok');
  PERFORM pg_temp.check_eq('...stored with no translation', pg_temp.w(crs, 'get rid of'), '∅[]C');
  PERFORM pg_temp.check_eq('filter missing: the one word',
    pg_temp.pg(pg_temp.rpc(ed, format('studio_course_words_page(%L, NULL, ''missing'')', crs))), '1|1/1|123/1/120|get rid of..get rid of|1');
  PERFORM pg_temp.check_eq('filter unchecked: the file''s 120',
    pg_temp.pg(pg_temp.rpc(ed, format('studio_course_words_page(%L, NULL, ''unchecked'')', crs))), '120|1/3|123/1/120|word001..word050|50');
  PERFORM pg_temp.check_eq('lookup: a word with no translation falls through (1A)', pg_temp.lookup('get rid of', crs), 'none');
  PERFORM pg_temp.check_eq('lookup: a translated word [control]', pg_temp.lookup('break the ice', crs), 'растопить лёд/author');

  -- ── Update ────────────────────────────────────────────────────────────
  SELECT id INTO wid FROM course_words WHERE course_id = crs AND phrase_key = 'word001';
  PERFORM pg_temp.check_eq('lapsed seat: update forbidden',
    pg_temp.res(pg_temp.rpc(lap, format('studio_course_word_update(%L, %L, ''новое'', NULL)', crs, wid))), 'forbidden');
  PERFORM pg_temp.check_eq('lapsed seat: word unchanged', pg_temp.w(crs, 'word001'), 'слово1[]u');
  PERFORM pg_temp.check_eq('active seat: update ok [control]',
    pg_temp.res(pg_temp.rpc(ed, format('studio_course_word_update(%L, %L, ''новое'', ''a note'')', crs, wid))), 'ok');
  PERFORM pg_temp.check_eq('...stored, checked', pg_temp.w(crs, 'word001'), 'новое[a note]C');
  SELECT id INTO wid2 FROM course_words WHERE course_id = crs AND phrase_key = 'word002';
  PERFORM pg_temp.check_eq('update unchanged values: marks checked',
    pg_temp.res(pg_temp.rpc(ed, format('studio_course_word_update(%L, %L, ''слово2'', NULL)', crs, wid2))) || '/' || pg_temp.w(crs, 'word002'), 'ok/слово2[]C');
  PERFORM pg_temp.check_eq('update: another course''s word through this course',
    pg_temp.res(pg_temp.rpc(ed, format('studio_course_word_update(%L, %L, ''x'', NULL)', crs, wother))), 'not_found');
  PERFORM pg_temp.check_eq('update: other course''s editor on its own word [control]',
    pg_temp.res(pg_temp.rpc(oth, format('studio_course_word_update(%L, %L, ''своё'', NULL)', crs2, wother))), 'ok');
  PERFORM pg_temp.check_eq('update: clears a translation (1A)',
    pg_temp.res(pg_temp.rpc(ed, format('studio_course_word_update(%L, %L, '''', '''')', crs, wid))) || '/' || pg_temp.w(crs, 'word001'), 'ok/∅[]C');

  -- ── Delete: a tombstone (2A) ──────────────────────────────────────────
  SELECT id INTO wid FROM course_words WHERE course_id = crs AND phrase_key = 'word003';
  PERFORM pg_temp.check_eq('lapsed seat: delete forbidden',
    pg_temp.res(pg_temp.rpc(lap, format('studio_course_word_delete(%L, %L)', crs, wid))) || '/' || pg_temp.w(crs, 'word003'), 'forbidden/слово3[]u');
  PERFORM pg_temp.check_eq('active seat: delete ok [control]',
    pg_temp.res(pg_temp.rpc(ed, format('studio_course_word_delete(%L, %L)', crs, wid))) || '/' || pg_temp.w(crs, 'word003'), 'ok/слово3[]CD');
  PERFORM pg_temp.check_eq('delete twice: not_found',
    pg_temp.res(pg_temp.rpc(ed, format('studio_course_word_delete(%L, %L)', crs, wid))), 'not_found');
  PERFORM pg_temp.check_eq('a deleted word: not on the page',
    pg_temp.pg(pg_temp.rpc(ed, format('studio_course_words_page(%L, ''word003'')', crs))), '0|1/1|122/2/117|-|0');
  PERFORM pg_temp.check_eq('a deleted word: not in the lookup', pg_temp.lookup('word003', crs), 'none');
  PERFORM pg_temp.check_eq('...a live one is [control]', pg_temp.lookup('word004', crs), 'слово4/author');
  PERFORM pg_temp.check_eq('update a deleted word: not_found',
    pg_temp.res(pg_temp.rpc(ed, format('studio_course_word_update(%L, %L, ''x'', NULL)', crs, wid))), 'not_found');

  -- The course-file re-import keeps skipping it (2A), and the re-emitted counts say so.
  r := pg_temp.put(crs, '[{"phrase":"word003","translation":"снова"},{"phrase":"word004","translation":"снова4"}]');
  PERFORM pg_temp.check_eq('course file: deleted word skipped; added/updated/unchanged/skipped_edited/skipped_deleted/missing/total',
    concat_ws('/', r->>'added', r->>'updated', r->>'unchanged', r->>'skipped_edited', r->>'skipped_deleted', r->>'missing_from_file', r->>'total'),
    '0/1/0/0/1/121/122');
  PERFORM pg_temp.check_eq('...still deleted, untouched', pg_temp.w(crs, 'word003'), 'слово3[]CD');
  PERFORM pg_temp.check_eq('...and the unedited word updated [control]', pg_temp.w(crs, 'word004'), 'снова4[]u');

  -- A manual add brings it back with the typed values (+2).
  r := pg_temp.rpc(ed, format('studio_course_word_add(%L, ''word003'', ''вернулось'')', crs));
  PERFORM pg_temp.check_eq('add a deleted phrase: restored', pg_temp.res(r) || '/' || (r->>'restored') || '/' || pg_temp.w(crs, 'word003'), 'ok/true/вернулось[]C');
  PERFORM pg_temp.check_eq('...one row per phrase still', (SELECT count(*)::text FROM course_words WHERE course_id = crs AND phrase_key = 'word003'), '1');

  -- ── Studio import ─────────────────────────────────────────────────────
  PERFORM pg_temp.rpc(ed, format('studio_course_word_delete(%L, %L)', crs, wid));
  PERFORM pg_temp.check_eq('anon: import denied (no grant)',
    pg_temp.res(pg_temp.rpc(NULL, format('studio_course_words_import(%L, ''[{"phrase":"x"}]'', false)', crs))), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner: import forbidden',
    pg_temp.res(pg_temp.rpc(lrn, format('studio_course_words_import(%L, ''[{"phrase":"x"}]'', false)', crs))), 'forbidden');
  PERFORM pg_temp.check_eq('lapsed seat: import forbidden',
    pg_temp.res(pg_temp.rpc(lap, format('studio_course_words_import(%L, ''[{"phrase":"lapsed new"}]'', false)', crs))) || '/' || pg_temp.w(crs, 'lapsed new'), 'forbidden/none');

  big := '['
    '{"phrase":"word003","translation":"из файла"},'                -- 1 deleted -> restored
    '{"phrase":"word005","translation":"слово5"},'                  -- 2 same -> unchanged, stays unchecked (+3)
    '{"phrase":"word006","translation":"иное6"},'                   -- 3 changed -> updated, checked
    '{"phrase":"word007","translation":"","note":null},'            -- 4 empty -> keeps слово7, unchanged
    '{"phrase":"word008","note":"a new note"},'                     -- 5 note only -> updated
    '{"phrase":"break the ice","translation":"сломать лёд"},'       -- 6 edited in Studio -> overwritten (Q4)
    '{"phrase":"brand new","translation":"новенькое"},'             -- 7 added
    '{"phrase":"bare phrase"},'                                     -- 8 added, no translation
    '{"phrase":"I would rather not do that","translation":"x"},'    -- 9 refused: too_many_words
    '{"phrase":"Brand New","translation":"дубль"},'                 -- 10 refused: duplicate
    '{"phrase":"x","translation":"y","extra":1},'                   -- 11 refused: invalid_shape
    '{"phrase":"long","translation":"' || repeat('а', 101) || '"}'  -- 12 refused: translation_too_long
  ']';
  r := pg_temp.rpc(ed, format('studio_course_words_import(%L, %L, true)', crs, big));
  PERFORM pg_temp.check_eq('import preview: a/r/u/n/x/total', pg_temp.icounts(r), '2/1/3/2/4/122');
  PERFORM pg_temp.check_eq('import preview: refused rows and why',
    (SELECT string_agg((x->>'position') || ':' || (x->>'error'), ',') FROM jsonb_array_elements(r->'refused_rows') x),
    '9:too_many_words,10:duplicate,11:invalid_shape,12:translation_too_long');
  PERFORM pg_temp.check_eq('import preview: wrote nothing', pg_temp.w(crs, 'brand new') || '/' || pg_temp.w(crs, 'word003') || '/' || pg_temp.w(crs, 'word006'),
    'none/вернулось[]CD/слово6[]u');

  r := pg_temp.rpc(ed, format('studio_course_words_import(%L, %L, false)', crs, big));
  PERFORM pg_temp.check_eq('import write: a/r/u/n/x/total', pg_temp.icounts(r), '2/1/3/2/4/125');
  PERFORM pg_temp.check_eq('restored by import (+2)', pg_temp.w(crs, 'word003'), 'из файла[]C');
  PERFORM pg_temp.check_eq('unchanged: stays unchecked (+3)', pg_temp.w(crs, 'word005'), 'слово5[]u');
  PERFORM pg_temp.check_eq('changed: updated and checked', pg_temp.w(crs, 'word006'), 'иное6[]C');
  PERFORM pg_temp.check_eq('empty translation keeps the old one, unchecked', pg_temp.w(crs, 'word007'), 'слово7[]u');
  PERFORM pg_temp.check_eq('note only: kept translation, new note', pg_temp.w(crs, 'word008'), 'слово8[a new note]C');
  PERFORM pg_temp.check_eq('edited in Studio: overwritten (Q4)', pg_temp.w(crs, 'break the ice'), 'сломать лёд[idiom]C');
  PERFORM pg_temp.check_eq('added: brand new / bare phrase', pg_temp.w(crs, 'brand new') || '/' || pg_temp.w(crs, 'bare phrase'), 'новенькое[]C/∅[]C');
  PERFORM pg_temp.check_eq('refused rows: not written', pg_temp.w(crs, 'long') || '/' || pg_temp.w(crs, 'x'), 'none/none');

  r := pg_temp.rpc(ed, format('studio_course_words_import(%L, %L, false)', crs, big));
  PERFORM pg_temp.check_eq('re-import the same file: nothing added or updated', pg_temp.icounts(r), '0/0/0/8/4/125');
  PERFORM pg_temp.check_eq('re-import: no duplicates in the course',
    (SELECT count(*) || '/' || count(DISTINCT phrase_key) FROM course_words WHERE course_id = crs), '125/125');
  PERFORM pg_temp.check_eq('re-import: word005 still unchecked (+3)', pg_temp.w(crs, 'word005'), 'слово5[]u');

  SELECT '[' || string_agg('{"phrase":"w"}', ',') || ']' INTO big FROM generate_series(1, 10001);
  PERFORM pg_temp.check_eq('import: 10,001 rows refused', pg_temp.icounts(pg_temp.rpc(ed, format('studio_course_words_import(%L, %L, true)', crs, big))), 'too_many_rows');
  SELECT '[' || string_agg('{"phrase":"w"}', ',') || ']' INTO big FROM generate_series(1, 10000);
  PERFORM pg_temp.check_eq('import: 10,000 rows accepted [control]',
    pg_temp.icounts(pg_temp.rpc(ed, format('studio_course_words_import(%L, %L, true)', crs, big))), '1/0/0/0/9999/125');
  PERFORM pg_temp.check_eq('import: not an array / empty',
    pg_temp.res(pg_temp.rpc(ed, format('studio_course_words_import(%L, ''{}'', true)', crs))) || '/' ||
    pg_temp.res(pg_temp.rpc(ed, format('studio_course_words_import(%L, ''[]'', true)', crs))), 'not_an_array/empty');

  -- No direct table access was granted.
  PERFORM pg_temp.check_eq('editor: SELECT on the table still denied',
    pg_temp.as_role('authenticated', ed, 'SELECT count(*)::text FROM public.course_words'), 'ERR:42501');

  RAISE NOTICE 'PASS-139 PASS: 139 full protocol, % cells', (SELECT cells FROM pg_temp.tally);
END;
$$;

ROLLBACK;
