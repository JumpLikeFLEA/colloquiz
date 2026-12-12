-- ============================================================
-- 129_writing_checks.sql
--
-- WRITE-007, docs/decisions/0313: an AI check on a writing task. One row per
-- check: the exact text analysed, its status and the result. SQL decides who
-- may check (writing_ai_allowance), one check per task (a failed one may be
-- retried) and a daily cap. The pipeline (WRITE-008) claims, finishes or
-- fails a row with the service role.
--
-- Print rule (scripts/board/backlog.mjs, M3 section header), at write time
-- and again before commit:
--   latest migration before this one        -> 128_lesson_completion_listens.sql
--   latest body of the account-delete RPC   -> 126_lesson_listens.sql
-- Re-emitted bodies, each from its latest definition:
--   delete_my_account     126 (one added DELETE, section 5)
-- REQUIRES 041 (lessons, lesson_versions), 104 (provider_usage_events),
-- 125 (_lesson_access_at), 126, profiles.deleted_at.
--
-- ── 1. writing_checks ──────────────────────────────────────────────────
-- Not keyed by writing_submissions (0313 Decision 6, a deviation from 0225
-- Decision 13): a practice answer has no submission row. The row keeps the
-- text as it was when the learner pressed the button, so quotes are checked
-- against it and a later edit of the answer does not break it. Kept until the
-- account is closed (privacy policy 1.17, section 7).
--   One check per task: a partial unique index over (user, lesson, block)
--   where status is not 'failed'. A failed check leaves the slot free.
--   Owner-read RLS through a column grant that leaves out usage, failure and
--   lease_until (the 096 shape). No author or teacher policy: nobody else
--   reads a check yet (0313 Decision 6). No app-role writes.
--   Course delete: not added to course_delete_blockers. ASSUMPTION, not
--   measured: a check needs the lesson page open, and a signed-in open records
--   a lesson_opens row, which is already the 'opens' blocker. If that ever
--   fails, the course delete cascades the checks with it.
--
-- ── 2. writing_ai_allowance ────────────────────────────────────────────
-- The one place that decides who gets the check (0225 Decision 13): today any
-- signed-in profile that is not deleted (0313 Decision 1). A plans table plugs
-- in here.
--
-- ── 3. request_writing_check ───────────────────────────────────────────
-- Checks, in order, each with its own code: signed in; the allowance; a
-- published lesson whose published version has the block as a writing task;
-- the body (1..4000 with a non-whitespace character); the lesson open for the
-- caller (_lesson_access_at); then, under a per-user advisory lock, a check
-- already made for the slot (already_checked, with its id), and the daily
-- cap (10 in a rolling 24 hours, voice's number, 096; failed checks do not
-- count, as a failed voice analysis gives its send back, 097). Practice and
-- ticked tasks alike (0313 Decision 3).
--
-- ── 4. Pipeline functions (service role) ────────────────────────────────
-- claim (a lease, the 097 shape), finish, fail. finish and fail write only a
-- row still in progress, so a late result writes nothing.
--
-- ── 5. delete_my_account ───────────────────────────────────────────────
-- The profile row stays (docs/adr/0002), so the FK cascade never fires: an
-- explicit DELETE.
--
-- ── 6. provider_usage_events.feature ───────────────────────────────────
-- Widened with 'writing_analysis' (0313 Decision 9). Existing rows all hold
-- one of the two old values, so none becomes invalid.
--
-- Safe to re-apply.
-- ============================================================

BEGIN;

-- == 1. writing_checks ====================================================
CREATE TABLE IF NOT EXISTS writing_checks (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID        NOT NULL REFERENCES profiles(id)        ON DELETE CASCADE,
  course_id         UUID        NOT NULL REFERENCES courses(id)         ON DELETE CASCADE,
  lesson_id         UUID        NOT NULL REFERENCES lessons(id)         ON DELETE CASCADE,
  block_id          TEXT        NOT NULL,
  lesson_version_id UUID        NOT NULL REFERENCES lesson_versions(id) ON DELETE CASCADE,
  body              TEXT        NOT NULL,
  status            TEXT        NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending', 'analysing', 'done', 'failed')),
  result            JSONB,
  prompt_version    TEXT,
  model             TEXT,
  usage             JSONB,
  lease_until       TIMESTAMPTZ,
  failure           TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at       TIMESTAMPTZ,
  CONSTRAINT writing_checks_body_len  CHECK (char_length(body) <= 4000),
  CONSTRAINT writing_checks_body_text CHECK (body ~ '\S')
);
CREATE UNIQUE INDEX IF NOT EXISTS writing_checks_one_per_task
  ON writing_checks (user_id, lesson_id, block_id) WHERE status <> 'failed';
CREATE INDEX IF NOT EXISTS writing_checks_user_day_idx
  ON writing_checks (user_id, created_at) WHERE status <> 'failed';

ALTER TABLE writing_checks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE writing_checks FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, user_id, course_id, lesson_id, block_id, lesson_version_id, body, status, result,
              prompt_version, model, created_at, updated_at, finished_at)
  ON writing_checks TO authenticated;

DROP POLICY IF EXISTS "writing_checks: owner read" ON writing_checks;
CREATE POLICY "writing_checks: owner read"
  ON writing_checks FOR SELECT
  USING (user_id = (SELECT auth.uid()));


-- == 2. writing_ai_allowance =============================================
CREATE OR REPLACE FUNCTION writing_ai_allowance(p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p_user_id IS NOT NULL
     AND EXISTS (SELECT 1 FROM profiles p WHERE p.id = p_user_id AND p.deleted_at IS NULL);
$$;

REVOKE ALL ON FUNCTION writing_ai_allowance(UUID) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION writing_check_daily_limit()
RETURNS INTEGER LANGUAGE sql IMMUTABLE AS $$ SELECT 10 $$;
REVOKE ALL ON FUNCTION writing_check_daily_limit() FROM public, anon, authenticated;


-- == 3. request_writing_check =============================================
CREATE OR REPLACE FUNCTION request_writing_check(p_lesson_id UUID, p_block_id TEXT, p_body TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me     UUID := auth.uid();
  v_lesson lessons%ROWTYPE;
  v_block  JSONB;
  v_state  TEXT;
  v_prev   UUID;
  v_day    INTEGER;
  v_oldest TIMESTAMPTZ;
  v_id     UUID;
BEGIN
  IF v_me IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'unauthenticated');
  END IF;
  IF NOT writing_ai_allowance(v_me) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_allowed');
  END IF;

  SELECT * INTO v_lesson FROM lessons WHERE id = p_lesson_id;
  IF NOT FOUND OR v_lesson.published_version_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_found');
  END IF;

  SELECT b INTO v_block
  FROM lesson_versions v, jsonb_array_elements(v.document) b
  WHERE v.id = v_lesson.published_version_id
    AND jsonb_typeof(v.document) = 'array'
    AND b->>'id' = p_block_id
  LIMIT 1;
  IF v_block IS NULL OR v_block->>'kind' IS DISTINCT FROM 'task' OR v_block->>'type' IS DISTINCT FROM 'writing' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_a_writing_block');
  END IF;

  IF p_body IS NULL OR char_length(p_body) > 4000 OR p_body !~ '\S' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_body');
  END IF;

  SELECT a.state INTO v_state FROM _lesson_access_at(p_lesson_id, v_me, now()) a;
  IF v_state IS DISTINCT FROM 'open' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'lesson_not_open');
  END IF;

  -- Serialise one learner's requests: the slot check and the daily count
  -- below must see each other's rows.
  PERFORM pg_advisory_xact_lock(hashtextextended('writing_checks:' || v_me::text, 0));

  SELECT c.id INTO v_prev FROM writing_checks c
  WHERE c.user_id = v_me AND c.lesson_id = p_lesson_id AND c.block_id = p_block_id
    AND c.status <> 'failed'
  LIMIT 1;
  IF v_prev IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'already_checked', 'check_id', v_prev);
  END IF;

  -- The ten newest counted checks in the window; the oldest of them is the
  -- one whose leaving frees a place (the 096 shape).
  SELECT count(*), min(created_at) INTO v_day, v_oldest
  FROM (
    SELECT c.created_at
    FROM writing_checks c
    WHERE c.user_id = v_me AND c.status <> 'failed'
      AND c.created_at > now() - INTERVAL '24 hours'
    ORDER BY c.created_at DESC
    LIMIT writing_check_daily_limit()
  ) w;
  IF v_day >= writing_check_daily_limit() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'daily_cap',
      'retry_at', to_char((v_oldest + INTERVAL '24 hours') AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
  END IF;

  INSERT INTO writing_checks (user_id, course_id, lesson_id, block_id, lesson_version_id, body)
  VALUES (v_me, v_lesson.course_id, p_lesson_id, p_block_id, v_lesson.published_version_id, p_body)
  RETURNING id INTO v_id;

  RETURN jsonb_build_object('ok', true, 'check_id', v_id);
END;
$$;

REVOKE ALL ON FUNCTION request_writing_check(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION request_writing_check(UUID, TEXT, TEXT) TO authenticated;


-- == 4. Pipeline functions (service role) =================================
CREATE OR REPLACE FUNCTION writing_check_claim(p_check_id UUID, p_lease_seconds INTEGER DEFAULT 150)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row     writing_checks%ROWTYPE;
  v_status  TEXT;
  v_seconds INTEGER := LEAST(GREATEST(COALESCE(p_lease_seconds, 150), 10), 600);
BEGIN
  UPDATE writing_checks
     SET status = 'analysing', lease_until = now() + make_interval(secs => v_seconds), updated_at = now()
   WHERE id = p_check_id
     AND status IN ('pending', 'analysing')
     AND (lease_until IS NULL OR lease_until <= now())
  RETURNING * INTO v_row;

  IF FOUND THEN
    RETURN jsonb_build_object('claimed', true, 'course_id', v_row.course_id, 'lesson_id', v_row.lesson_id,
                              'block_id', v_row.block_id, 'lesson_version_id', v_row.lesson_version_id,
                              'body', v_row.body);
  END IF;

  SELECT status INTO v_status FROM writing_checks WHERE id = p_check_id;
  RETURN jsonb_build_object('claimed', false, 'status', COALESCE(v_status, 'missing'));
END;
$$;

REVOKE ALL ON FUNCTION writing_check_claim(UUID, INTEGER) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION writing_check_claim(UUID, INTEGER) TO service_role;

CREATE OR REPLACE FUNCTION writing_check_finish(
  p_check_id       UUID,
  p_result         JSONB,
  p_prompt_version TEXT,
  p_model          TEXT,
  p_usage          JSONB
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE writing_checks
     SET status = 'done', result = p_result, prompt_version = p_prompt_version, model = p_model,
         usage = p_usage, lease_until = NULL, failure = NULL, updated_at = now(), finished_at = now()
   WHERE id = p_check_id
     AND status IN ('pending', 'analysing');
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION writing_check_finish(UUID, JSONB, TEXT, TEXT, JSONB) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION writing_check_finish(UUID, JSONB, TEXT, TEXT, JSONB) TO service_role;

CREATE OR REPLACE FUNCTION writing_check_fail(p_check_id UUID, p_failure TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE writing_checks
     SET status = 'failed', failure = left(p_failure, 200), lease_until = NULL,
         updated_at = now(), finished_at = now()
   WHERE id = p_check_id
     AND status IN ('pending', 'analysing');
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION writing_check_fail(UUID, TEXT) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION writing_check_fail(UUID, TEXT) TO service_role;


-- == 5. delete_my_account: from 126, one added DELETE =====================
CREATE OR REPLACE FUNCTION delete_my_account()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me       UUID := auth.uid();
  v_blocking JSONB;
  v_voice    TEXT[];
  v_imp_objs TEXT[];
  v_imp_files TEXT[];
BEGIN
  IF v_me IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'unauthenticated');
  END IF;

  SELECT jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name))
    INTO v_blocking
  FROM groups g
  WHERE g.owner_id = v_me
    AND EXISTS (
      SELECT 1 FROM group_members m
      WHERE m.group_id = g.id AND m.user_id <> v_me
    );

  IF v_blocking IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'owns_groups', 'groups', v_blocking);
  END IF;

  DELETE FROM groups g
  WHERE g.owner_id = v_me
    AND NOT EXISTS (
      SELECT 1 FROM group_members m
      WHERE m.group_id = g.id AND m.user_id <> v_me
    );

  DELETE FROM group_members WHERE user_id = v_me;

  -- Every object under the caller's segment, sent or not.
  SELECT COALESCE(array_agg(o.name ORDER BY o.name), ARRAY[]::TEXT[])
    INTO v_voice
  FROM storage.objects o
  WHERE o.bucket_id = 'voice-recordings'
    AND (storage.foldername(o.name))[2] = v_me::text;
  INSERT INTO voice_object_deletions (object_name, reason)
  SELECT unnest(v_voice), 'account_deleted'
  ON CONFLICT (object_name) DO NOTHING;

  DELETE FROM voice_feedback f
  USING voice_submissions s
  WHERE s.id = f.submission_id AND s.user_id = v_me;
  -- PROG-012 (0235): the notebook, own notes and summaries included. The profile row stays, so
  -- the ON DELETE CASCADE from profiles would never fire.
  DELETE FROM notebook_entries         WHERE user_id = v_me;
  DELETE FROM notebook_summaries       WHERE user_id = v_me;
  DELETE FROM voice_submissions        WHERE user_id = v_me;
  -- WRITE-002 (0225 Decision 10): written answers and the feedback on them.
  DELETE FROM writing_feedback f
  USING writing_submissions s
  WHERE s.id = f.submission_id AND s.user_id = v_me;
  DELETE FROM writing_submissions      WHERE user_id = v_me;
  -- 129 (0313): the texts the caller checked with AI, with their feedback.
  DELETE FROM writing_checks           WHERE user_id = v_me;
  -- VOICE-011: the send ledger. The profile row stays, so its ON DELETE CASCADE never fires;
  -- analyses went with the takes above.
  DELETE FROM voice_analysis_sends     WHERE user_id = v_me;
  DELETE FROM run_final_comments       WHERE user_id = v_me;
  -- CNT-018 (docs/decisions/0203): the caller's course imports. The profile row stays, so the
  -- ON DELETE CASCADE would never fire. What the rows and the bucket still hold is returned
  -- for the route to remove (the voice_objects pattern); the daily sweep catches what fails.
  SELECT COALESCE(array_agg(o.name ORDER BY o.name), ARRAY[]::TEXT[])
    INTO v_imp_objs
  FROM storage.objects o
  WHERE o.bucket_id = 'course-imports'
    AND (storage.foldername(o.name))[1] = v_me::text;
  SELECT COALESCE(array_agg(c.anthropic_file_id), ARRAY[]::TEXT[])
    INTO v_imp_files
  FROM course_imports c
  WHERE c.user_id = v_me AND c.anthropic_file_id IS NOT NULL;
  DELETE FROM course_imports           WHERE user_id = v_me;

  DELETE FROM notifications            WHERE user_id = v_me;
  DELETE FROM notification_preferences WHERE user_id = v_me;
  DELETE FROM quiz_sessions            WHERE user_id = v_me;
  DELETE FROM lesson_attempts          WHERE user_id = v_me;
  DELETE FROM signup_acquisitions      WHERE user_id = v_me;
  DELETE FROM lesson_opens             WHERE user_id = v_me;
  -- 126 (0310): the clips the caller listened to.
  DELETE FROM lesson_listens           WHERE user_id = v_me;
  DELETE FROM run_invites              WHERE claimed_by = v_me;
  DELETE FROM run_enrolments           WHERE user_id = v_me;
  DELETE FROM course_entitlements      WHERE user_id = v_me;
  -- 125 (0307): the caller's free-access passes, with the admin's note on them.
  DELETE FROM access_passes            WHERE user_id = v_me;
  -- TCH-001 (privacy-policy.md §9: "then deleted outright").
  DELETE FROM teacher_student_links    WHERE student_id = v_me OR teacher_id = v_me;
  DELETE FROM teacher_join_tokens      WHERE teacher_id = v_me;
  -- TCH-002: the caller's own groups (memberships cascade). Memberships of the
  -- caller as a student go with the link deletes above (trigger, section 3).
  DELETE FROM teacher_groups           WHERE teacher_id = v_me;
  -- TCH-004 (0144 Q4; privacy-policy.md §9): every conversation the caller is a
  -- party to, both sides. Messages (and anything a later card hangs off them)
  -- go with the conversation by ON DELETE CASCADE.
  DELETE FROM teacher_conversations    WHERE student_id = v_me OR teacher_id = v_me;
  -- TCH-005 (privacy-policy.md §9: "removed from the teacher's groups and homework"):
  -- the caller's own assignments (targets cascade) and, as a student, their direct
  -- targets. Group-derived homework ended with the 077 membership trigger.
  DELETE FROM homework_assignments     WHERE teacher_id = v_me;
  DELETE FROM homework_targets         WHERE student_id = v_me;
  -- TCH-007 (0154 Decision 8): the caller's seat, with its public name and the
  -- admin's notes. The profile row stays, so the cascade would not remove it.
  DELETE FROM author_seats             WHERE user_id = v_me;
  -- COH-016 (privacy-policy.md section 9: "delete your calendar feed token"). The profile
  -- row stays, so the ON DELETE CASCADE on the token table would never fire.
  DELETE FROM calendar_feed_tokens     WHERE user_id = v_me;
  -- COH-010 (privacy-policy.md section 9: "your Telegram chat id"). The profile row
  -- stays, so the ON DELETE CASCADE on these tables would never fire.
  DELETE FROM telegram_link_tokens     WHERE user_id = v_me;
  DELETE FROM telegram_links           WHERE user_id = v_me;

  UPDATE profiles
     SET full_name           = NULL,
         city                = NULL,
         display_name        = 'Deleted user',
         avatar_url          = NULL,
         leaderboard_opt_out = TRUE,
         deleted_at          = now()
   WHERE id = v_me;

  RETURN jsonb_build_object('ok', true, 'voice_objects', to_jsonb(v_voice),
                            'import_objects', to_jsonb(v_imp_objs), 'import_files', to_jsonb(v_imp_files));
END;
$$;

REVOKE ALL ON FUNCTION delete_my_account() FROM public, anon;
GRANT EXECUTE ON FUNCTION delete_my_account() TO authenticated;


-- == 6. provider_usage_events.feature =====================================
ALTER TABLE provider_usage_events DROP CONSTRAINT IF EXISTS provider_usage_events_feature_check;
ALTER TABLE provider_usage_events ADD CONSTRAINT provider_usage_events_feature_check
  CHECK (feature IN ('voice_analysis', 'course_import', 'writing_analysis'));

COMMIT;
