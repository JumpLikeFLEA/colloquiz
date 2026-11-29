-- ============================================================
-- 114_voice_single_check.sql — a voice exercise with one AI check
-- (docs/decisions/0261, step 2)
--
-- A voice task block may carry "singleCheck": true (lib/lessons/taskBlocks.ts,
-- 0261 Decision 1). Three functions read it from the lesson document. Nothing
-- else changes: no table, column, policy or grant.
--
--   submit_voice_recording  latest body 096. Two additions:
--     * already_checked: an exercise's slot is closed while its current take has
--       an analysis that is neither hidden nor failed (0261 Decision 2). Tested
--       after the duplicate test and before the ledger insert, under the slot's
--       FOR UPDATE lock, so two Checks of one slot serialise.
--     * an exercise send that the caps trigger let through with analysed FALSE (a
--       cohort send over a cap) is refused with the trigger's own PT429 (0261
--       Decision 3), so a Check is never spent on nothing. The RAISE leaves the
--       inner block (which catches unique_violation only) and rolls the send back.
--   review_queue            latest body 073. Skips singleCheck slots (0261
--                           Decision 6). The inbox and the Reviews badge read it.
--   save_voice_feedback     latest body 094. Refuses ai_only_task for a take of
--                           an exercise, read from the take's lesson version.
--
-- Bodies are copied verbatim from those migrations; every change is marked "114".
-- Weekly, before, interim and after tasks behave exactly as before.
--
-- Written, not applied to hosted. Safe to re-apply: CREATE OR REPLACE with
-- unchanged signatures, then the same REVOKE/GRANT.
-- Verify: supabase/verify/114_voice_single_check.sql.
-- ============================================================

BEGIN;

-- ── 1. submit_voice_recording (re-emitted from 096) ─────────────────────
CREATE OR REPLACE FUNCTION submit_voice_recording(
  p_submission_id UUID,
  p_lesson_id     UUID,
  p_block_id      TEXT,
  p_object_name   TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me        UUID := auth.uid();
  v_lesson    lessons%ROWTYPE;
  v_block     JSONB;
  v_state     TEXT;
  v_enrolment UUID;
  v_object    storage.objects%ROWTYPE;
  v_mime      TEXT;
  v_prev      voice_submissions%ROWTYPE;
  v_fb        voice_feedback%ROWTYPE;
  v_has_fb    BOOLEAN := FALSE;
  v_send      UUID;
  v_analysed  BOOLEAN;
  v_single    BOOLEAN;
  v_count     INTEGER;
  v_oldest    TIMESTAMPTZ;
BEGIN
  IF v_me IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'unauthenticated');
  END IF;

  SELECT * INTO v_lesson FROM lessons WHERE id = p_lesson_id;
  IF NOT FOUND OR v_lesson.published_version_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_found');
  END IF;

  -- The block must be a voice task in the PUBLISHED version, not a draft.
  SELECT b INTO v_block
  FROM lesson_versions v, jsonb_array_elements(v.document) b
  WHERE v.id = v_lesson.published_version_id
    AND jsonb_typeof(v.document) = 'array'
    AND b->>'id' = p_block_id
  LIMIT 1;
  IF v_block IS NULL OR v_block->>'kind' IS DISTINCT FROM 'task' OR v_block->>'type' IS DISTINCT FROM 'voice' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_a_voice_block');
  END IF;
  -- 114 (0261 Decision 1): a voice exercise with one AI check.
  v_single := (v_block->>'singleCheck') IS NOT DISTINCT FROM 'true';

  SELECT a.state INTO v_state FROM _lesson_access_at(p_lesson_id, v_me, now()) a;
  IF v_state IS DISTINCT FROM 'open' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'lesson_not_open');
  END IF;

  -- The enrolment the lesson is open through right now: the same per-run
  -- unlock _lesson_access_at takes the MIN of (058), taken per run. Latest
  -- run first, so a learner in run 1 (ended) and run 2 (in progress) files
  -- under run 2.
  SELECT e.id INTO v_enrolment
  FROM run_enrolments e
  JOIN course_runs r ON r.id = e.run_id
  WHERE e.user_id = v_me
    AND e.revoked_at IS NULL
    AND r.course_id = v_lesson.course_id
    AND (
      CASE
        WHEN v_lesson.access_level <> 'entitled' THEN TRUE
        WHEN v_lesson.week IS NULL THEN r.ends_at <= now()
        ELSE LEAST(r.starts_at + make_interval(days => 7 * (v_lesson.week - 1)), r.ends_at) <= now()
      END
    )
  ORDER BY r.starts_at DESC, e.enrolled_at DESC
  LIMIT 1;

  IF v_enrolment IS NULL THEN
    -- VOICE-010: a caller with an enrolment in this course (not revoked, any run)
    -- keeps 060's rule: the take is the enrolment's or it is refused. Only a
    -- caller with none files a self-paced take, and only on a published course.
    IF EXISTS (
         SELECT 1 FROM run_enrolments e
         JOIN course_runs r ON r.id = e.run_id
         WHERE e.user_id = v_me AND e.revoked_at IS NULL AND r.course_id = v_lesson.course_id
       )
       OR NOT EXISTS (SELECT 1 FROM courses c WHERE c.id = v_lesson.course_id AND c.status = 'published')
    THEN
      RETURN jsonb_build_object('ok', false, 'error', 'not_enrolled');
    END IF;
  END IF;

  -- The upload must already be in the bucket, under this caller and this
  -- submission id.
  IF p_object_name IS NULL
     OR p_object_name !~ (
       '^' || v_lesson.course_id::text || '/' || v_me::text || '/' || p_submission_id::text
       || '\.(webm|ogg|m4a)$'
     ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_object_name');
  END IF;
  SELECT * INTO v_object FROM storage.objects
  WHERE bucket_id = 'voice-recordings' AND name = p_object_name;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'object_missing');
  END IF;
  v_mime := v_object.metadata->>'mimetype';
  IF v_mime IS NULL OR v_mime NOT IN ('audio/webm', 'audio/ogg', 'audio/mp4') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_content_type');
  END IF;

  -- Serialise re-sends of one slot. The enrolment's slot is (enrolment, lesson,
  -- block); the self-paced slot is (user, lesson, block) with no enrolment, so the
  -- user is part of the match and NULL matches NULL.
  SELECT * INTO v_prev FROM voice_submissions
  WHERE user_id = v_me
    AND enrolment_id IS NOT DISTINCT FROM v_enrolment
    AND lesson_id = p_lesson_id
    AND block_id = p_block_id
  FOR UPDATE;

  IF FOUND THEN
    SELECT * INTO v_fb FROM voice_feedback WHERE submission_id = v_prev.id;
    v_has_fb := FOUND;
    IF v_has_fb AND v_fb.published_at IS NOT NULL THEN
      RETURN jsonb_build_object('ok', false, 'error', 'locked');
    END IF;
    -- Sending the current take again must not "replace" it with itself:
    -- that would queue the live object for deletion.
    IF v_prev.id = p_submission_id THEN
      RETURN jsonb_build_object('ok', false, 'error', 'duplicate_submission');
    END IF;
    -- 114 (0261 Decision 2): an exercise is checked once. The check comes back when
    -- its analysis is hidden or failed, or was dropped while paused (no row left).
    IF v_single AND EXISTS (
      SELECT 1 FROM voice_analyses a
      WHERE a.submission_id = v_prev.id AND a.hidden_at IS NULL AND a.status <> 'failed'
    ) THEN
      RETURN jsonb_build_object('ok', false, 'error', 'already_checked');
    END IF;
  END IF;

  -- One subtransaction: if the insert hits a unique violation (the id is
  -- already used, or a concurrent first send of the same slot won), the
  -- replaced take's deletion and queueing are undone with it.
  BEGIN
    -- VOICE-011: the ledger row FIRST. The caps trigger may refuse here (PT429), before
    -- the previous take is touched; the error leaves the function and rolls back whatever
    -- it did. It decides analysed; a cohort send over a cap is accepted with analysed FALSE.
    INSERT INTO voice_analysis_sends (user_id, lesson_id, block_id, submission_id, slot)
    VALUES (v_me, p_lesson_id, p_block_id, p_submission_id,
            CASE WHEN v_enrolment IS NULL THEN 'self_paced' ELSE 'enrolment' END)
    RETURNING id, analysed INTO v_send, v_analysed;

    -- 114 (0261 Decision 3): an exercise send is never accepted without its analysis.
    -- The trigger lets a cohort send over a cap through with analysed FALSE; refuse it
    -- with the trigger's own error, so nothing of this send is kept.
    IF v_single AND NOT v_analysed THEN
      SELECT count(*) INTO v_count
      FROM voice_analysis_sends
      WHERE user_id = v_me AND lesson_id = p_lesson_id AND block_id = p_block_id
        AND analysed AND counted;
      IF v_count >= voice_analysis_task_limit() THEN
        RAISE EXCEPTION 'voice analysis cap reached for this task (% sends)', voice_analysis_task_limit()
          USING ERRCODE = 'PT429', DETAIL = 'task_cap';
      END IF;
      SELECT min(w.created_at) INTO v_oldest
      FROM (
        SELECT created_at
        FROM voice_analysis_sends
        WHERE user_id = v_me AND analysed AND counted
          AND created_at > now() - INTERVAL '24 hours'
        ORDER BY created_at DESC
        LIMIT voice_analysis_daily_limit()
      ) w;
      RAISE EXCEPTION 'voice analysis daily cap reached (% in 24 hours)', voice_analysis_daily_limit()
        USING ERRCODE = 'PT429', DETAIL = 'daily_cap',
              HINT = COALESCE(to_char((v_oldest + INTERVAL '24 hours') AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), '');
    END IF;

    IF v_prev.id IS NOT NULL THEN
      -- The replaced take goes (a draft feedback cascades with it and is
      -- re-inserted for the new take below), and its object is queued.
      IF v_prev.object_name IS NOT NULL THEN
        INSERT INTO voice_object_deletions (object_name, reason)
        VALUES (v_prev.object_name, 'replaced')
        ON CONFLICT (object_name) DO NOTHING;
      END IF;
      DELETE FROM voice_submissions WHERE id = v_prev.id;
    END IF;

    INSERT INTO voice_submissions (
      id, enrolment_id, user_id, course_id, lesson_id, block_id,
      lesson_version_id, object_name, content_type, size_bytes
    ) VALUES (
      p_submission_id, v_enrolment, v_me, v_lesson.course_id, p_lesson_id, p_block_id,
      v_lesson.published_version_id, p_object_name, v_mime,
      NULLIF(v_object.metadata->>'size', '')::BIGINT
    );

    IF v_analysed THEN
      INSERT INTO voice_analyses (submission_id, send_id) VALUES (p_submission_id, v_send);
    END IF;

    IF v_has_fb THEN
      INSERT INTO voice_feedback (submission_id, body, updated_by, created_at, updated_at, published_at)
      VALUES (p_submission_id, v_fb.body, v_fb.updated_by, v_fb.created_at, v_fb.updated_at, NULL);
    END IF;
  EXCEPTION WHEN unique_violation THEN
    RETURN jsonb_build_object('ok', false, 'error', 'duplicate_submission');
  END;

  RETURN jsonb_build_object(
    'ok', true,
    'submission_id', p_submission_id,
    'slot', CASE WHEN v_enrolment IS NULL THEN 'self_paced' ELSE 'enrolment' END,
    'analysed', v_analysed,
    'replaced_object', CASE WHEN v_prev.id IS NOT NULL THEN v_prev.object_name END
  );
END;
$$;

REVOKE ALL ON FUNCTION submit_voice_recording(UUID, UUID, TEXT, TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION submit_voice_recording(UUID, UUID, TEXT, TEXT) TO authenticated;


-- ── 2. review_queue (re-emitted from 073) ───────────────────────────────
CREATE OR REPLACE FUNCTION review_queue(
  p_course_id UUID    DEFAULT NULL,
  p_run_id    UUID    DEFAULT NULL,
  p_week      INTEGER DEFAULT NULL,
  p_status    TEXT    DEFAULT NULL
)
RETURNS TABLE (
  course_id             UUID,
  course_title          TEXT,
  run_id                UUID,
  run_title             TEXT,
  run_starts_at         TIMESTAMPTZ,
  run_ends_at           TIMESTAMPTZ,
  enrolment_id          UUID,
  tier                  TEXT,
  user_id               UUID,
  learner_email         TEXT,
  invitee_name          TEXT,
  invitee_contact       TEXT,
  lesson_id             UUID,
  lesson_title          TEXT,
  lesson_ordinal        INTEGER,
  week                  INTEGER,
  opens_at              TIMESTAMPTZ,
  block_id              TEXT,
  block_prompt          JSONB,
  block_max_seconds     INTEGER,
  submission_id         UUID,
  submitted_at          TIMESTAMPTZ,
  recording_removed     BOOLEAN,
  feedback_body         JSONB,
  feedback_updated_at   TIMESTAMPTZ,
  feedback_published_at TIMESTAMPTZ,
  status                TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH me AS (SELECT auth.uid() AS uid),
  courses_ok AS (
    SELECT c.id, c.title
    FROM courses c, me
    WHERE (p_course_id IS NULL OR c.id = p_course_id)
      AND can_edit_course(c.id, me.uid)
  ),
  enrolments AS (
    SELECT e.id AS enrolment_id, e.user_id, e.tier,
           r.id AS run_id, r.title AS run_title, r.starts_at, r.ends_at,
           co.id AS course_id, co.title AS course_title
    FROM run_enrolments e
    JOIN course_runs r ON r.id = e.run_id
    JOIN courses_ok co ON co.id = r.course_id
    WHERE e.revoked_at IS NULL
      AND (p_run_id IS NULL OR r.id = p_run_id)
  ),
  published_blocks AS (
    SELECT l.id AS lesson_id, b->>'id' AS block_id, b AS block
    FROM lessons l
    JOIN courses_ok co ON co.id = l.course_id
    JOIN lesson_versions v ON v.id = l.published_version_id
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(v.document) = 'array' THEN v.document ELSE '[]'::jsonb END
    ) b
    WHERE b->>'kind' = 'task' AND b->>'type' = 'voice'
  ),
  slots AS (
    -- Every published voice block for every enrolment of its course…
    SELECT en.enrolment_id, pb.lesson_id, pb.block_id, pb.block
    FROM enrolments en
    JOIN lessons l ON l.course_id = en.course_id
    JOIN published_blocks pb ON pb.lesson_id = l.id
    UNION
    -- …plus a submitted slot whose block is no longer published, described
    -- from the version the take was recorded against.
    SELECT s.enrolment_id, s.lesson_id, s.block_id, ob.block
    FROM voice_submissions s
    JOIN enrolments en ON en.enrolment_id = s.enrolment_id
    LEFT JOIN LATERAL (
      SELECT b AS block
      FROM lesson_versions v
      CROSS JOIN LATERAL jsonb_array_elements(
        CASE WHEN jsonb_typeof(v.document) = 'array' THEN v.document ELSE '[]'::jsonb END
      ) b
      WHERE v.id = s.lesson_version_id AND b->>'id' = s.block_id
      LIMIT 1
    ) ob ON TRUE
    WHERE NOT EXISTS (
      SELECT 1 FROM published_blocks pb
      WHERE pb.lesson_id = s.lesson_id AND pb.block_id = s.block_id
    )
  ),
  rows AS (
    SELECT
      en.course_id, en.course_title,
      en.run_id, en.run_title, en.starts_at, en.ends_at,
      en.enrolment_id, en.tier, en.user_id,
      learner_contact_label(en.user_id) AS learner_email,
      inv.invitee_name, inv.invitee_contact,
      l.id AS lesson_id, l.title AS lesson_title, l.ordinal AS lesson_ordinal, l.week,
      CASE
        WHEN l.access_level <> 'entitled' THEN en.starts_at
        WHEN l.week IS NULL THEN en.ends_at
        ELSE LEAST(en.starts_at + make_interval(days => 7 * (l.week - 1)), en.ends_at)
      END AS opens_at,
      sl.block_id,
      sl.block->'prompt' AS block_prompt,
      NULLIF(sl.block->>'maxSeconds', '')::INTEGER AS block_max_seconds,
      s.id AS submission_id, s.submitted_at,
      (s.id IS NOT NULL AND s.object_name IS NULL) AS recording_removed,
      f.body AS feedback_body, f.updated_at AS feedback_updated_at, f.published_at AS feedback_published_at
    FROM slots sl
    JOIN enrolments en ON en.enrolment_id = sl.enrolment_id
    JOIN lessons l ON l.id = sl.lesson_id
    JOIN auth.users u ON u.id = en.user_id
    LEFT JOIN LATERAL (
      SELECT i.invitee_name, i.invitee_contact
      FROM run_invites i
      WHERE i.enrolment_id = en.enrolment_id
      ORDER BY i.claimed_at DESC NULLS LAST
      LIMIT 1
    ) inv ON TRUE
    LEFT JOIN voice_submissions s
      ON s.enrolment_id = sl.enrolment_id AND s.lesson_id = sl.lesson_id AND s.block_id = sl.block_id
    LEFT JOIN voice_feedback f ON f.submission_id = s.id
    -- 114 (0261 Decision 6): a voice exercise is AI only, never a review slot.
    WHERE (sl.block->>'singleCheck') IS DISTINCT FROM 'true'
  ),
  labelled AS (
    SELECT rows.*,
      CASE
        WHEN submission_id IS NULL AND opens_at > now() THEN 'not_open'
        WHEN submission_id IS NULL THEN 'not_sent'
        WHEN feedback_body IS NULL THEN 'waiting'
        WHEN feedback_published_at IS NULL THEN 'draft'
        ELSE 'answered'
      END AS status
    FROM rows
  )
  SELECT course_id, course_title, run_id, run_title, starts_at, ends_at,
         enrolment_id, tier, user_id, learner_email, invitee_name, invitee_contact,
         lesson_id, lesson_title, lesson_ordinal, week, opens_at,
         block_id, block_prompt, block_max_seconds,
         submission_id, submitted_at, recording_removed,
         feedback_body, feedback_updated_at, feedback_published_at, status
  FROM labelled
  WHERE (p_week IS NULL OR week = p_week)
    AND (p_status IS NULL OR status = p_status)
  ORDER BY (status = 'waiting') DESC, submitted_at ASC NULLS LAST,
           starts_at, week NULLS FIRST, lesson_ordinal, block_id, learner_email;
$$;

REVOKE ALL ON FUNCTION review_queue(UUID, UUID, INTEGER, TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION review_queue(UUID, UUID, INTEGER, TEXT) TO authenticated;


-- ── 3. save_voice_feedback (re-emitted from 094) ────────────────────────
CREATE OR REPLACE FUNCTION save_voice_feedback(
  p_submission_id UUID,
  p_body          JSONB,
  p_publish       BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me        UUID := auth.uid();
  v_course    UUID;
  v_enrolment UUID;
  v_published TIMESTAMPTZ;
  v_version   UUID;
  v_block_id  TEXT;
BEGIN
  IF v_me IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'unauthenticated');
  END IF;

  SELECT course_id, enrolment_id, lesson_version_id, block_id
  INTO v_course, v_enrolment, v_version, v_block_id
  FROM voice_submissions WHERE id = p_submission_id;
  -- Not found and not an editor read the same, so a non-editor cannot probe
  -- which submission ids exist.
  IF v_course IS NULL OR NOT can_edit_course(v_course, v_me) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;

  -- VOICE-010: a self-paced take has no written feedback, only the AI analysis.
  IF v_enrolment IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'self_paced_take');
  END IF;

  -- 114 (0261 Decision 6): a voice exercise gets the AI analysis only, read from the
  -- version the take was recorded against.
  IF EXISTS (
    SELECT 1
    FROM lesson_versions v
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(v.document) = 'array' THEN v.document ELSE '[]'::jsonb END
    ) b
    WHERE v.id = v_version AND b->>'id' = v_block_id
      AND (b->>'singleCheck') IS NOT DISTINCT FROM 'true'
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'ai_only_task');
  END IF;

  IF NOT _feedback_content_valid(p_body) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_feedback');
  END IF;

  INSERT INTO voice_feedback (submission_id, body, updated_by, published_at)
  VALUES (p_submission_id, p_body, v_me, CASE WHEN p_publish THEN now() END)
  ON CONFLICT (submission_id) DO UPDATE
    SET body         = EXCLUDED.body,
        updated_by   = EXCLUDED.updated_by,
        updated_at   = now(),
        -- One-way: once published it stays published (the block is locked
        -- on it), and a later save edits the live text.
        published_at = COALESCE(voice_feedback.published_at, EXCLUDED.published_at)
  RETURNING published_at INTO v_published;

  RETURN jsonb_build_object('ok', true, 'published_at', v_published);
END;
$$;

REVOKE ALL ON FUNCTION save_voice_feedback(UUID, JSONB, BOOLEAN) FROM public, anon;
GRANT EXECUTE ON FUNCTION save_voice_feedback(UUID, JSONB, BOOLEAN) TO authenticated;

COMMIT;
