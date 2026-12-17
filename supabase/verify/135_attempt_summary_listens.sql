-- ============================================================
-- supabase/verify/135_attempt_summary_listens.sql
--
-- Full protocol for migration 135 (PROG-027, docs/decisions/0330). NOT a
-- migration: run as postgres, after 135 is applied. Seeds its own data and
-- ROLLS BACK. A failed assertion aborts with "PASS-135 FAIL: ...". Every
-- "absent" is paired with a "present" (the positive control) that differs by
-- the one row in question.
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
    RAISE EXCEPTION 'PASS-135 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

CREATE FUNCTION pg_temp.version(p_lesson UUID, p_doc JSONB, p_at TIMESTAMPTZ)
RETURNS UUID LANGUAGE sql AS $$
  INSERT INTO lesson_versions (lesson_id, document, source, created_at)
  VALUES (p_lesson, p_doc, 'editor', p_at) RETURNING id;
$$;

CREATE FUNCTION pg_temp.answer(p_user UUID, p_version UUID, p_block TEXT)
RETURNS VOID LANGUAGE sql AS $$
  INSERT INTO lesson_attempts (id, user_id, lesson_version_id, block_id, earned, possible, created_at)
  VALUES (gen_random_uuid(), p_user, p_version, p_block, 1, 1, '2026-01-02');
$$;

CREATE FUNCTION pg_temp.hear(p_user UUID, p_version UUID, p_block TEXT)
RETURNS VOID LANGUAGE sql AS $$
  INSERT INTO lesson_listens (user_id, lesson_version_id, block_id, first_listened_at, source)
  VALUES (p_user, p_version, p_block, '2026-01-03', 'played');
$$;

CREATE FUNCTION pg_temp.open(p_user UUID, p_lesson UUID)
RETURNS VOID LANGUAGE sql AS $$
  INSERT INTO lesson_opens (user_id, lesson_id, first_opened_at, last_opened_at)
  VALUES (p_user, p_lesson, '2026-01-02', '2026-01-02');
$$;

-- The caller's summary: 'slug:complete/answered/total/best,...' or 'none'.
CREATE FUNCTION pg_temp.summary(p_user UUID, p_course UUID)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE got TEXT;
BEGIN
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('role', 'authenticated', true);
  got := (SELECT COALESCE(string_agg(lesson_slug || ':' || complete || '/' || exercises_answered || '/'
                                     || exercises_total || '/' || COALESCE(best_percent::text, '-'),
                                     ',' ORDER BY lesson_slug), 'none')
          FROM public.get_course_attempt_summary(p_course));
  PERFORM set_config('role', 'postgres', true);
  RETURN got;
END;
$$;

DO $$
DECLARE
  u UUID[] := ARRAY(SELECT gen_random_uuid() FROM generate_series(1, 12));
  c UUID; c2 UUID; l_aud UUID; l_mix UUID; l_ex UUID; l_rep UUID; l_oth UUID;
  va UUID; vm UUID; vex UUID; vr1 UUID; vr2 UUID; vo UUID; got TEXT;
BEGIN
  INSERT INTO auth.users (id, aud, role, email)
  SELECT x, 'authenticated', 'authenticated', 'v135-' || x || '@verify.test' FROM unnest(u) x;

  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url, listed)
  VALUES ('v135', 'Started', 'A2', 'published', 'self_paced', 's', 'c', true) RETURNING id INTO c;
  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url, listed)
  VALUES ('v135-other', 'Other', 'A2', 'published', 'self_paced', 's', 'c', true) RETURNING id INTO c2;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES
    (c, 1, 'Audio', 'audio', 'anyone'), (c, 2, 'Mixed', 'mixed', 'anyone'),
    (c, 3, 'Ex', 'ex', 'anyone'), (c, 4, 'Rep', 'rep', 'anyone'),
    (c2, 1, 'Other', 'other', 'anyone');
  SELECT id INTO l_aud FROM lessons WHERE course_id = c AND slug = 'audio';
  SELECT id INTO l_mix FROM lessons WHERE course_id = c AND slug = 'mixed';
  SELECT id INTO l_ex  FROM lessons WHERE course_id = c AND slug = 'ex';
  SELECT id INTO l_rep FROM lessons WHERE course_id = c AND slug = 'rep';
  SELECT id INTO l_oth FROM lessons WHERE course_id = c2;

  va  := pg_temp.version(l_aud, '[{"id":"b1","kind":"theory","type":"audio","url":"https://x.test/1.mp3"},
                                  {"id":"b2","kind":"theory","type":"audio","url":"https://x.test/2.mp3"},
                                  {"id":"t1","kind":"theory","type":"paragraph"}]', '2026-01-01');
  vm  := pg_temp.version(l_mix, '[{"id":"a1","kind":"theory","type":"audio","url":"https://x.test/1.mp3"},
                                  {"id":"p1","kind":"practice","type":"selection","payload":{}},
                                  {"id":"p2","kind":"practice","type":"selection","payload":{}}]', '2026-01-01');
  vex := pg_temp.version(l_ex,  '[{"id":"p1","kind":"practice","type":"selection","payload":{}}]', '2026-01-01');
  vr1 := pg_temp.version(l_rep, '[{"id":"r1","kind":"theory","type":"audio","url":"https://x.test/r1.mp3"},
                                  {"id":"r2","kind":"theory","type":"audio","url":"https://x.test/r2.mp3"}]', '2026-01-01');
  vr2 := pg_temp.version(l_rep, '[{"id":"r3","kind":"theory","type":"audio","url":"https://x.test/r3.mp3"}]', '2026-02-01');
  vo  := pg_temp.version(l_oth, '[{"id":"o1","kind":"theory","type":"audio","url":"https://x.test/o1.mp3"},
                                  {"id":"o2","kind":"theory","type":"audio","url":"https://x.test/o2.mp3"}]', '2026-01-01');
  UPDATE lessons l SET published_version_id = x.v
  FROM (VALUES (l_aud, va), (l_mix, vm), (l_ex, vex), (l_rep, vr2), (l_oth, vo)) x(l, v)
  WHERE l.id = x.l;

  PERFORM pg_temp.check_eq('get_course_attempt_summary: anon / authenticated may execute',
    has_function_privilege('anon', 'get_course_attempt_summary(uuid)', 'EXECUTE')::text || '/' ||
    has_function_privilege('authenticated', 'get_course_attempt_summary(uuid)', 'EXECUTE')::text, 'false/true');

  -- ── Audio-only lesson ──────────────────────────────────────────────────
  PERFORM pg_temp.hear(u[1], va, 'b1');                                   -- 1 of 2: the card's case
  PERFORM pg_temp.check_eq('audio-only, 1 of 2 heard: present, started, not complete',
    pg_temp.summary(u[1], c), 'audio:false/0/0/-');
  PERFORM pg_temp.hear(u[2], va, 'b1'); PERFORM pg_temp.hear(u[2], va, 'b2');
  PERFORM pg_temp.check_eq('audio-only, 2 of 2 heard (control): complete',
    pg_temp.summary(u[2], c), 'audio:true/0/0/-');
  PERFORM pg_temp.check_eq('denial: nothing heard, nothing done', pg_temp.summary(u[3], c), 'none');
  PERFORM pg_temp.open(u[4], l_aud);
  PERFORM pg_temp.check_eq('denial: opened only (no listen) stays absent', pg_temp.summary(u[4], c), 'none');
  PERFORM pg_temp.hear(u[4], va, 'b2');
  PERFORM pg_temp.check_eq('...the same learner after one listen (control)', pg_temp.summary(u[4], c), 'audio:false/0/0/-');

  -- A listen on a block that is no clip of its version (record_lesson_listen
  -- refuses one; seeded as postgres to prove the summary does not lean on that).
  PERFORM pg_temp.hear(u[5], va, 't1');
  PERFORM pg_temp.check_eq('denial: a listen on a non-clip block', pg_temp.summary(u[5], c), 'none');
  PERFORM pg_temp.hear(u[5], va, 'b1');
  PERFORM pg_temp.check_eq('...plus a real clip (control)', pg_temp.summary(u[5], c), 'audio:false/0/0/-');

  -- Another user's listen.
  PERFORM pg_temp.check_eq('denial: u[1]''s listen does not show for u[6]', pg_temp.summary(u[6], c), 'none');

  -- Another course's listen.
  PERFORM pg_temp.hear(u[7], vo, 'o1');
  PERFORM pg_temp.check_eq('denial: a listen in another course', pg_temp.summary(u[7], c), 'none');
  PERFORM pg_temp.check_eq('...that course''s own summary (control)', pg_temp.summary(u[7], c2), 'other:false/0/0/-');

  -- ── Mixed lesson: exercises_* keep counting exercises only ─────────────
  PERFORM pg_temp.hear(u[8], vm, 'a1');
  PERFORM pg_temp.check_eq('mixed, the clip heard, no exercise: present, 0 of 2 exercises',
    pg_temp.summary(u[8], c), 'mixed:false/0/2/-');
  PERFORM pg_temp.answer(u[8], vm, 'p1');
  PERFORM pg_temp.check_eq('...plus one exercise: 1 of 2', pg_temp.summary(u[8], c), 'mixed:false/1/2/-');
  PERFORM pg_temp.answer(u[8], vm, 'p2');
  PERFORM pg_temp.check_eq('...plus both: complete, scored', pg_temp.summary(u[8], c), 'mixed:true/2/2/100');

  -- ── Unchanged: an exercise-only lesson ─────────────────────────────────
  PERFORM pg_temp.open(u[9], l_ex);
  PERFORM pg_temp.check_eq('exercises only, opened: absent, as before', pg_temp.summary(u[9], c), 'none');
  PERFORM pg_temp.answer(u[9], vex, 'p1');
  PERFORM pg_temp.check_eq('...answered (control): complete, as before', pg_temp.summary(u[9], c), 'ex:true/1/1/100');

  -- ── Any version: a listen on an older version still counts ─────────────
  PERFORM pg_temp.hear(u[10], vr1, 'r1');
  PERFORM pg_temp.check_eq('a clip of the old version, 1 of 2: started', pg_temp.summary(u[10], c), 'rep:false/0/0/-');
  -- r3 belongs to v2 only: a listen recorded against v1 for it holds no clip.
  PERFORM pg_temp.hear(u[11], vr1, 'r3');
  PERFORM pg_temp.check_eq('denial: a block id of v2 recorded against v1', pg_temp.summary(u[11], c), 'none');
  PERFORM pg_temp.hear(u[11], vr2, 'r3');
  PERFORM pg_temp.check_eq('...the same id against v2 (control): complete', pg_temp.summary(u[11], c), 'rep:true/0/0/-');

  -- ── No session: no rows ────────────────────────────────────────────────
  PERFORM set_config('request.jwt.claims', '{}', true);
  PERFORM set_config('role', 'authenticated', true);
  got := (SELECT count(*)::text FROM public.get_course_attempt_summary(c));
  PERFORM set_config('role', 'postgres', true);
  PERFORM pg_temp.check_eq('no auth.uid(): no rows', got, '0');

  RAISE NOTICE 'PASS-135: % cells', (SELECT cells FROM pg_temp.tally);
END;
$$;

ROLLBACK;
