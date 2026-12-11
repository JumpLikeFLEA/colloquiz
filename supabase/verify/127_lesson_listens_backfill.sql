-- ============================================================
-- supabase/verify/127_lesson_listens_backfill.sql
--
-- Protocol for migration 127 (PROG-026, docs/decisions/0310 Decision 5). NOT
-- a migration: run as postgres AFTER 127 and BEFORE 128 (128 changes the rule
-- this reads and drops _backfill_lesson_listens). Seeds its own learners,
-- calls the migration's own function, and ROLLS BACK. A failed assertion
-- aborts with "PASS-127 FAIL: ...". Every learner who must get no rows is
-- paired with one who must.
-- ============================================================
BEGIN;

CREATE TEMP TABLE tally (cells INTEGER NOT NULL);
INSERT INTO tally VALUES (0);

CREATE FUNCTION pg_temp.check_eq(p_label TEXT, p_got TEXT, p_want TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  RAISE NOTICE '% -> got % (want %)', p_label, p_got, p_want;
  UPDATE pg_temp.tally SET cells = cells + 1;
  IF p_got IS DISTINCT FROM p_want THEN
    RAISE EXCEPTION 'PASS-127 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

-- A learner's listens on a version, as 'block:source@time' ('none' if none).
CREATE FUNCTION pg_temp.rows(p_user UUID, p_version UUID)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT COALESCE(string_agg(block_id || ':' || source || '@' || to_char(first_listened_at AT TIME ZONE 'UTC', 'MM-DD'),
                             ',' ORDER BY block_id), 'none')
  FROM lesson_listens WHERE user_id = p_user AND lesson_version_id = p_version;
$$;

CREATE FUNCTION pg_temp.version(p_lesson UUID, p_doc JSONB, p_at TIMESTAMPTZ)
RETURNS UUID LANGUAGE sql AS $$
  INSERT INTO lesson_versions (lesson_id, document, source, created_at)
  VALUES (p_lesson, p_doc, 'editor', p_at) RETURNING id;
$$;

CREATE FUNCTION pg_temp.answer(p_user UUID, p_version UUID, p_block TEXT, p_at TIMESTAMPTZ)
RETURNS VOID LANGUAGE sql AS $$
  INSERT INTO lesson_attempts (id, user_id, lesson_version_id, block_id, earned, possible, created_at)
  VALUES (gen_random_uuid(), p_user, p_version, p_block, 1, 1, p_at);
$$;

DO $$
DECLARE
  a UUID := gen_random_uuid();  -- complete on v1 of the mixed lesson by its exercise
  e UUID := gen_random_uuid();  -- the same, with one clip already 'played' since 126
  o UUID := gen_random_uuid();  -- opened the audio-only lesson: complete on open today
  n UUID := gen_random_uuid();  -- opened the mixed lesson, answered nothing
  p UUID := gen_random_uuid();  -- answered one of two exercises
  q UUID := gen_random_uuid();  -- complete on a lesson with no clip
  c UUID; l_mix UUID; l_aud UUID; l_two UUID; l_none UUID;
  v1 UUID; v2 UUID; va UUID; vt UUID; vn UUID; got INTEGER;
BEGIN
  INSERT INTO auth.users (id, aud, role, email)
  SELECT x.id, 'authenticated', 'authenticated', x.tag || '-' || x.id || '@verify.test'
  FROM (VALUES (a,'a'),(e,'e'),(o,'o'),(n,'n'),(p,'p'),(q,'q')) x(id, tag);

  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url, listed)
  VALUES ('v127', 'Backfill', 'A2', 'published', 'self_paced', 's', 'c', true) RETURNING id INTO c;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (c, 1, 'Mixed', 'mixed', 'anyone') RETURNING id INTO l_mix;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (c, 2, 'Audio', 'audio', 'anyone') RETURNING id INTO l_aud;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (c, 3, 'Two', 'two', 'anyone') RETURNING id INTO l_two;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (c, 4, 'None', 'none', 'anyone') RETURNING id INTO l_none;

  -- The mixed lesson: v1 (two clips, one exercise), later republished as v2
  -- (one exercise, a different clip). Learners completed v1.
  v1 := pg_temp.version(l_mix, '[{"id":"a1","kind":"theory","type":"audio","url":"https://x.test/1.mp3"},
                                 {"id":"p1","kind":"practice","type":"selection","payload":{}},
                                 {"id":"a2","kind":"theory","type":"audio","url":"https://x.test/2.mp3"}]', '2026-01-01');
  v2 := pg_temp.version(l_mix, '[{"id":"p1","kind":"practice","type":"selection","payload":{}},
                                 {"id":"a3","kind":"theory","type":"audio","url":"https://x.test/3.mp3"}]', '2026-02-01');
  UPDATE lessons SET published_version_id = v2 WHERE id = l_mix;
  va := pg_temp.version(l_aud, '[{"id":"b1","kind":"theory","type":"audio","url":"https://x.test/b.mp3"},
                                 {"id":"t1","kind":"theory","type":"paragraph"}]', '2026-01-01');
  UPDATE lessons SET published_version_id = va WHERE id = l_aud;
  vt := pg_temp.version(l_two, '[{"id":"p1","kind":"practice","type":"selection","payload":{}},
                                 {"id":"p2","kind":"practice","type":"selection","payload":{}},
                                 {"id":"a1","kind":"theory","type":"audio","url":"https://x.test/1.mp3"}]', '2026-01-01');
  UPDATE lessons SET published_version_id = vt WHERE id = l_two;
  vn := pg_temp.version(l_none, '[{"id":"p1","kind":"practice","type":"selection","payload":{}}]', '2026-01-01');
  UPDATE lessons SET published_version_id = vn WHERE id = l_none;

  PERFORM pg_temp.answer(a, v1, 'p1', '2026-01-05');
  PERFORM pg_temp.answer(e, v1, 'p1', '2026-01-06');
  INSERT INTO lesson_listens (user_id, lesson_version_id, block_id, first_listened_at, source) VALUES (e, v1, 'a1', '2026-03-01', 'played');
  INSERT INTO lesson_opens (user_id, lesson_id, first_opened_at, last_opened_at) VALUES (o, l_aud, '2026-01-07', '2026-01-08');
  INSERT INTO lesson_opens (user_id, lesson_id, first_opened_at, last_opened_at) VALUES (n, l_mix, '2026-01-07', '2026-01-07');
  PERFORM pg_temp.answer(p, vt, 'p1', '2026-01-09');
  PERFORM pg_temp.answer(q, vn, 'p1', '2026-01-10');

  -- The rule 127 reads must still be 075's: 128 not applied yet.
  PERFORM pg_temp.check_eq('075''s rule in force: complete for a / e / o / n / p / q',
    (SELECT string_agg(COALESCE(c2.complete::text, 'no row'), '/' ORDER BY x.ord)
       FROM (VALUES (1, a, l_mix), (2, e, l_mix), (3, o, l_aud), (4, n, l_mix), (5, p, l_two), (6, q, l_none)) x(ord, u, l)
       LEFT JOIN lesson_completion(NULL, ARRAY[c]) c2 ON c2.user_id = x.u AND c2.lesson_id = x.l),
    'true/true/true/false/false/true');
  PERFORM pg_temp.check_eq('_backfill_lesson_listens: anon / authenticated may execute',
    has_function_privilege('anon', '_backfill_lesson_listens()', 'EXECUTE')::text || '/' ||
    has_function_privilege('authenticated', '_backfill_lesson_listens()', 'EXECUTE')::text, 'false/false');

  -- ── The backfill ────────────────────────────────────────────────────────
  -- 127 already ran over everyone else, so what this call inserts is the
  -- seeded learners' rows: a (2) + e (1, a1 stays played) + o (1).
  got := _backfill_lesson_listens();
  PERFORM pg_temp.check_eq('rows inserted', got::text, '4');

  PERFORM pg_temp.check_eq('a: both clips of v1, backfill, at the completion date', pg_temp.rows(a, v1), 'a1:backfill@01-05,a2:backfill@01-05');
  PERFORM pg_temp.check_eq('a: nothing on v2, the version a did not complete', pg_temp.rows(a, v2), 'none');
  PERFORM pg_temp.check_eq('e: the played row is kept, the other clip backfilled', pg_temp.rows(e, v1), 'a1:played@03-01,a2:backfill@01-06');
  PERFORM pg_temp.check_eq('o: the audio-only lesson''s clip, at the first open', pg_temp.rows(o, va), 'b1:backfill@01-07');
  PERFORM pg_temp.check_eq('n: opened but not complete, nothing', pg_temp.rows(n, v1) || '/' || pg_temp.rows(n, v2), 'none/none');
  PERFORM pg_temp.check_eq('p: one exercise of two, nothing', pg_temp.rows(p, vt), 'none');
  PERFORM pg_temp.check_eq('q: complete on a lesson with no clip, nothing', pg_temp.rows(q, vn), 'none');

  PERFORM pg_temp.check_eq('a second run inserts nothing', _backfill_lesson_listens()::text, '0');

  RAISE NOTICE 'PASS-127: % cells', (SELECT cells FROM pg_temp.tally);
END;
$$;

ROLLBACK;
