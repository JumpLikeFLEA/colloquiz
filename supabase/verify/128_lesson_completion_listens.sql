-- ============================================================
-- supabase/verify/128_lesson_completion_listens.sql
--
-- Full protocol for migration 128 (PROG-026, docs/decisions/0310 Decisions
-- 2-4). NOT a migration: run as postgres, after 128 is applied. Seeds its own
-- data and ROLLS BACK. A failed assertion aborts with "PASS-128 FAIL: ...".
-- Every "not complete" is paired with a "complete" on the same lesson that
-- differs by the one block in question.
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
    RAISE EXCEPTION 'PASS-128 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

-- One learner's row for one lesson:
-- 'complete/answered/total/best_percent/first-MMDD' or 'no row'.
CREATE FUNCTION pg_temp.st(p_user UUID, p_course UUID, p_lesson UUID)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT COALESCE((
    SELECT c.complete::text || '/' || c.exercises_answered || '/' || c.exercises_total || '/'
           || COALESCE(c.best_percent::text, '-') || '/'
           || COALESCE(to_char(c.completed_first_at AT TIME ZONE 'UTC', 'MMDD'), '-')
    FROM lesson_completion(p_user, ARRAY[p_course]) c WHERE c.lesson_id = p_lesson), 'no row');
$$;

CREATE FUNCTION pg_temp.version(p_lesson UUID, p_doc JSONB, p_at TIMESTAMPTZ)
RETURNS UUID LANGUAGE sql AS $$
  INSERT INTO lesson_versions (lesson_id, document, source, created_at)
  VALUES (p_lesson, p_doc, 'editor', p_at) RETURNING id;
$$;

CREATE FUNCTION pg_temp.answer(p_user UUID, p_version UUID, p_block TEXT, p_earned NUMERIC, p_at TIMESTAMPTZ)
RETURNS VOID LANGUAGE sql AS $$
  INSERT INTO lesson_attempts (id, user_id, lesson_version_id, block_id, earned, possible, created_at)
  VALUES (gen_random_uuid(), p_user, p_version, p_block, p_earned, 1, p_at);
$$;

CREATE FUNCTION pg_temp.hear(p_user UUID, p_version UUID, p_block TEXT, p_at TIMESTAMPTZ, p_source TEXT DEFAULT 'played')
RETURNS VOID LANGUAGE sql AS $$
  INSERT INTO lesson_listens (user_id, lesson_version_id, block_id, first_listened_at, source)
  VALUES (p_user, p_version, p_block, p_at, p_source);
$$;

CREATE FUNCTION pg_temp.open(p_user UUID, p_lesson UUID, p_at TIMESTAMPTZ)
RETURNS VOID LANGUAGE sql AS $$
  INSERT INTO lesson_opens (user_id, lesson_id, first_opened_at, last_opened_at) VALUES (p_user, p_lesson, p_at, p_at);
$$;

DO $$
DECLARE
  u UUID[] := ARRAY(SELECT gen_random_uuid() FROM generate_series(1, 14));
  c UUID; l_mix UUID; l_aud UUID; l_th UUID; l_ex UUID; l_rep UUID; l_flip UUID;
  vm UUID; va UUID; vth UUID; vex UUID; vr1 UUID; vr2 UUID; vf1 UUID; vf2 UUID; got TEXT;
BEGIN
  INSERT INTO auth.users (id, aud, role, email)
  SELECT x, 'authenticated', 'authenticated', 'v128-' || x || '@verify.test' FROM unnest(u) x;

  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url, listed)
  VALUES ('v128', 'Rule', 'A2', 'published', 'self_paced', 's', 'c', true) RETURNING id INTO c;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES
    (c, 1, 'Mixed', 'mixed', 'anyone'), (c, 2, 'Audio', 'audio', 'anyone'), (c, 3, 'Theory', 'theory', 'anyone'),
    (c, 4, 'Ex', 'ex', 'anyone'), (c, 5, 'Rep', 'rep', 'anyone'), (c, 6, 'Flip', 'flip', 'anyone');
  SELECT id INTO l_mix  FROM lessons WHERE course_id = c AND slug = 'mixed';
  SELECT id INTO l_aud  FROM lessons WHERE course_id = c AND slug = 'audio';
  SELECT id INTO l_th   FROM lessons WHERE course_id = c AND slug = 'theory';
  SELECT id INTO l_ex   FROM lessons WHERE course_id = c AND slug = 'ex';
  SELECT id INTO l_rep  FROM lessons WHERE course_id = c AND slug = 'rep';
  SELECT id INTO l_flip FROM lessons WHERE course_id = c AND slug = 'flip';

  vm  := pg_temp.version(l_mix, '[{"id":"a1","kind":"theory","type":"audio","url":"https://x.test/1.mp3"},
                                  {"id":"p1","kind":"practice","type":"selection","payload":{}},
                                  {"id":"a2","kind":"theory","type":"audio","url":"https://x.test/2.mp3"}]', '2026-01-01');
  va  := pg_temp.version(l_aud, '[{"id":"b1","kind":"theory","type":"audio","url":"https://x.test/b1.mp3"},
                                  {"id":"b2","kind":"theory","type":"audio","url":"https://x.test/b2.mp3"}]', '2026-01-01');
  vth := pg_temp.version(l_th,  '[{"id":"t1","kind":"theory","type":"paragraph"}]', '2026-01-01');
  vex := pg_temp.version(l_ex,  '[{"id":"p1","kind":"practice","type":"selection","payload":{}}]', '2026-01-01');
  vr1 := pg_temp.version(l_rep, '[{"id":"a1","kind":"theory","type":"audio","url":"https://x.test/1.mp3"}]', '2026-01-01');
  vr2 := pg_temp.version(l_rep, '[{"id":"a1","kind":"theory","type":"audio","url":"https://x.test/1.mp3"},
                                  {"id":"a9","kind":"theory","type":"audio","url":"https://x.test/9.mp3"}]', '2026-02-01');
  vf1 := pg_temp.version(l_flip, '[{"id":"t1","kind":"theory","type":"paragraph"}]', '2026-01-01');
  vf2 := pg_temp.version(l_flip, '[{"id":"a1","kind":"theory","type":"audio","url":"https://x.test/1.mp3"}]', '2026-02-01');
  UPDATE lessons l SET published_version_id = x.v
  FROM (VALUES (l_mix, vm), (l_aud, va), (l_th, vth), (l_ex, vex), (l_rep, vr2), (l_flip, vf2)) x(l, v)
  WHERE l.id = x.l;

  PERFORM pg_temp.check_eq('127''s one-off function is gone',
    (SELECT count(*)::text FROM pg_proc WHERE proname = '_backfill_lesson_listens'), '0');
  PERFORM pg_temp.check_eq('lesson_completion: anon / authenticated may execute',
    has_function_privilege('anon', 'lesson_completion(uuid, uuid[])', 'EXECUTE')::text || '/' ||
    has_function_privilege('authenticated', 'lesson_completion(uuid, uuid[])', 'EXECUTE')::text, 'false/false');

  -- ── Mixed lesson: an exercise and two clips ──────────────────────────────
  PERFORM pg_temp.answer(u[1], vm, 'p1', 1, '2026-01-02');                                   -- exercise only
  PERFORM pg_temp.answer(u[2], vm, 'p1', 0.5, '2026-01-02');                                 -- everything
  PERFORM pg_temp.hear(u[2], vm, 'a1', '2026-01-03'); PERFORM pg_temp.hear(u[2], vm, 'a2', '2026-01-04');
  PERFORM pg_temp.hear(u[3], vm, 'a1', '2026-01-03'); PERFORM pg_temp.hear(u[3], vm, 'a2', '2026-01-04');  -- clips only
  PERFORM pg_temp.answer(u[4], vm, 'p1', 1, '2026-01-02'); PERFORM pg_temp.hear(u[4], vm, 'a1', '2026-01-03');  -- one clip short
  PERFORM pg_temp.answer(u[5], vm, 'p1', 1, '2026-01-05');                                   -- backfilled clips
  PERFORM pg_temp.hear(u[5], vm, 'a1', '2026-01-05', 'backfill'); PERFORM pg_temp.hear(u[5], vm, 'a2', '2026-01-05', 'backfill');
  PERFORM pg_temp.answer(u[6], vm, 'p1', 1, '2026-01-02'); PERFORM pg_temp.hear(u[6], vm, 'a1', '2026-01-03');
  PERFORM pg_temp.hear(u[6], vm, 'zz', '2026-01-04');                                        -- a row for a block that is no clip

  PERFORM pg_temp.check_eq('mixed: the exercise, no clip', pg_temp.st(u[1], c, l_mix), 'false/1/1/-/-');
  PERFORM pg_temp.check_eq('mixed: the exercise and both clips (control)', pg_temp.st(u[2], c, l_mix), 'true/1/1/50/0104');
  PERFORM pg_temp.check_eq('mixed: both clips, no exercise', pg_temp.st(u[3], c, l_mix), 'false/0/1/-/-');
  PERFORM pg_temp.check_eq('mixed: the exercise and one clip', pg_temp.st(u[4], c, l_mix), 'false/1/1/-/-');
  PERFORM pg_temp.check_eq('mixed: backfilled clips count as listened', pg_temp.st(u[5], c, l_mix), 'true/1/1/100/0105');
  PERFORM pg_temp.check_eq('mixed: a stray block does not stand in for a2', pg_temp.st(u[6], c, l_mix), 'false/1/1/-/-');

  -- ── Audio-only lesson ───────────────────────────────────────────────────
  PERFORM pg_temp.open(u[7], l_aud, '2026-01-02');                                            -- opened only
  PERFORM pg_temp.open(u[8], l_aud, '2026-01-02');
  PERFORM pg_temp.hear(u[8], va, 'b1', '2026-01-03'); PERFORM pg_temp.hear(u[8], va, 'b2', '2026-01-06');
  PERFORM pg_temp.hear(u[9], va, 'b1', '2026-01-03');                                         -- one of two
  PERFORM pg_temp.check_eq('audio-only: opened, nothing heard (complete on open under 075)', pg_temp.st(u[7], c, l_aud), 'false/0/0/-/-');
  PERFORM pg_temp.check_eq('audio-only: both clips (control): no score, done at the last clip', pg_temp.st(u[8], c, l_aud), 'true/0/0/-/0106');
  PERFORM pg_temp.check_eq('audio-only: one of two clips', pg_temp.st(u[9], c, l_aud), 'false/0/0/-/-');

  -- ── Unchanged: theory only, exercises only ──────────────────────────────
  PERFORM pg_temp.open(u[10], l_th, '2026-01-02');
  PERFORM pg_temp.check_eq('theory only: complete on open, as before', pg_temp.st(u[10], c, l_th), 'true/0/0/-/0102');
  PERFORM pg_temp.check_eq('theory only: not opened, no row', pg_temp.st(u[11], c, l_th), 'no row');
  PERFORM pg_temp.answer(u[10], vex, 'p1', 1, '2026-01-03');
  PERFORM pg_temp.check_eq('exercises only: complete on the answer, as before', pg_temp.st(u[10], c, l_ex), 'true/1/1/100/0103');
  PERFORM pg_temp.open(u[11], l_ex, '2026-01-03');
  PERFORM pg_temp.check_eq('exercises only: opened, not answered', pg_temp.st(u[11], c, l_ex), 'false/0/1/-/-');

  -- ── Any version (0310 Decision 4) ───────────────────────────────────────
  PERFORM pg_temp.hear(u[12], vr1, 'a1', '2026-01-03');                                       -- v1 complete
  PERFORM pg_temp.hear(u[13], vr2, 'a1', '2026-02-03');                                       -- v2: one of two
  PERFORM pg_temp.check_eq('republished: complete on the old version stays complete', pg_temp.st(u[12], c, l_rep), 'true/0/0/-/0103');
  PERFORM pg_temp.check_eq('republished: the same clip on the new version, a9 missing', pg_temp.st(u[13], c, l_rep), 'false/0/0/-/-');
  PERFORM pg_temp.hear(u[13], vr2, 'a9', '2026-02-04');
  PERFORM pg_temp.check_eq('...with a9 (control)', pg_temp.st(u[13], c, l_rep), 'true/0/0/-/0204');

  -- ── Complete on open looks at the CURRENT version ────────────────────────
  PERFORM pg_temp.open(u[14], l_flip, '2026-02-02');
  PERFORM pg_temp.check_eq('opened; the current version has a clip', pg_temp.st(u[14], c, l_flip), 'false/0/0/-/-');
  PERFORM pg_temp.hear(u[14], vf2, 'a1', '2026-02-05');
  PERFORM pg_temp.check_eq('...heard (control)', pg_temp.st(u[14], c, l_flip), 'true/0/0/-/0205');
  UPDATE lessons SET published_version_id = vf1 WHERE id = l_flip;
  PERFORM pg_temp.check_eq('...back to the theory-only version, still complete', pg_temp.st(u[14], c, l_flip), 'true/0/0/-/0205');

  -- ── A caller reads the same rule ────────────────────────────────────────
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', u[8], 'role', 'authenticated')::text, true);
  PERFORM set_config('role', 'authenticated', true);
  got := (SELECT string_agg(lesson_slug || ':' || complete, ',' ORDER BY lesson_slug) FROM public.get_course_attempt_summary(c));
  PERFORM set_config('role', 'postgres', true);
  PERFORM pg_temp.check_eq('get_course_attempt_summary, the audio-only learner', got, 'audio:true');
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', u[7], 'role', 'authenticated')::text, true);
  PERFORM set_config('role', 'authenticated', true);
  got := (SELECT COALESCE(string_agg(lesson_slug || ':' || complete, ','), 'none') FROM public.get_course_attempt_summary(c));
  PERFORM set_config('role', 'postgres', true);
  PERFORM pg_temp.check_eq('...the learner who only opened it', got, 'none');

  RAISE NOTICE 'PASS-128: % cells', (SELECT cells FROM pg_temp.tally);
END;
$$;

ROLLBACK;
