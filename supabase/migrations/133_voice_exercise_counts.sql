-- ============================================================
-- 133_voice_exercise_counts.sql
--
-- VOICE-019 (#350, docs/decisions/0322). A voice exercise (a voice task
-- block with "singleCheck": true, 0261) is AI only: review_queue skips it and
-- save_voice_feedback refuses it with ai_only_task (114). The Studio learner
-- counts still counted its take as "sent" and could never count it as
-- "answered", so "N sent · N answered" showed a gap that never closes.
-- Reproduced on the local stack before this migration: a cohort enrolee with
-- one weekly take and one checked exercise take printed voices_sent 2,
-- voices_answered 0 from learner_roster(), and learner_recordings() returned
-- the exercise take with no feedback, which the learner page shows as
-- "Waiting" (RecordingItem.tsx feedbackStatus).
--
-- Print rule (scripts/board/backlog.mjs, M3 section header), at write time
-- and again before commit:
--   latest migration before this one        -> 132_course_delete_orders.sql
--   latest body of the account-delete RPC   -> 131_lava_payments.sql (not touched here)
-- Re-emitted bodies:
--   learner_roster       latest body 075. voices_sent / voices_answered count
--                        only takes whose block is not singleCheck. The take
--                        still makes its author a learner, opens its lesson
--                        and dates last activity, as before.
--   learner_lessons      latest body 075. The same rule for the per-lesson
--                        voices_sent / voices_answered on the learner page.
--   learner_recordings   latest body 064. One new output column, single_check,
--                        so the learner page shows an exercise take as AI
--                        feedback, not Waiting. A new return column cannot be
--                        added by CREATE OR REPLACE, so the function is dropped
--                        and created in this transaction, and its REVOKE/GRANT
--                        restated. Rows are unchanged.
--
-- The rule is 114's, read the way 114 reads it: from the version the take
-- was recorded against (voice_submissions.lesson_version_id), never from the
-- lesson's current published version, so an edit after the take cannot move
-- it in or out of the counts. A take whose block is missing from its version
-- counts as before (not an exercise). Every change is marked "133".
--
-- No table, column, policy or grant on a table changes. Signatures of
-- learner_roster and learner_lessons are unchanged.
-- REQUIRES 064, 075 (the bodies re-emitted), 114 (singleCheck).
-- Safe to re-apply: CREATE OR REPLACE, DROP FUNCTION IF EXISTS + CREATE.
-- Verify: supabase/verify/133_voice_exercise_counts.sql.
-- ============================================================

BEGIN;

-- 133: true when the take's block, in the version the take was recorded
-- against, is a voice exercise. 114's expression, in one place for the three
-- readers below. Internal: no app role may call it.
CREATE OR REPLACE FUNCTION _voice_take_is_exercise(p_version_id UUID, p_block_id TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM lesson_versions v
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(v.document) = 'array' THEN v.document ELSE '[]'::jsonb END
    ) b
    WHERE v.id = p_version_id AND b->>'id' = p_block_id
      AND (b->>'singleCheck') IS NOT DISTINCT FROM 'true'
  );
$$;

REVOKE ALL ON FUNCTION _voice_take_is_exercise(UUID, TEXT) FROM public, anon, authenticated;


-- == 1. learner_roster (re-emitted from 075) ===========================
CREATE OR REPLACE FUNCTION learner_roster(
  p_course_id UUID DEFAULT NULL,
  p_run_id    UUID DEFAULT NULL
)
RETURNS TABLE (
  course_id                UUID,
  course_title             TEXT,
  user_id                  UUID,
  learner_email            TEXT,
  enrolment_id             UUID,
  run_id                   UUID,
  run_title                TEXT,
  run_starts_at            TIMESTAMPTZ,
  tier                     TEXT,
  enrolment_revoked_at     TIMESTAMPTZ,
  invitee_name             TEXT,
  invitee_contact          TEXT,
  acquisition_source       TEXT,
  acquisition_course_id    UUID,
  acquisition_course_title TEXT,
  lessons_total            INTEGER,
  lessons_opened           INTEGER,
  lessons_completed        INTEGER,
  last_activity_at         TIMESTAMPTZ,
  voices_sent              INTEGER,
  voices_answered          INTEGER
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
  course_lessons AS (
    SELECT l.id AS lesson_id, l.course_id, l.published_version_id
    FROM lessons l
    JOIN courses_ok co ON co.id = l.course_id
  ),
  opens AS (
    SELECT cl.course_id, o.user_id, o.lesson_id, o.last_opened_at AS at
    FROM lesson_opens o
    JOIN course_lessons cl ON cl.lesson_id = o.lesson_id
  ),
  attempts AS (
    SELECT cl.course_id, a.user_id, v.lesson_id, max(a.created_at) AS at
    FROM lesson_attempts a
    JOIN lesson_versions v ON v.id = a.lesson_version_id
    JOIN course_lessons cl ON cl.lesson_id = v.lesson_id
    GROUP BY cl.course_id, a.user_id, v.lesson_id
  ),
  -- 0143: complete, not merely attempted. Counted over the same lessons as
  -- lessons_total (published), so completed can never exceed total.
  completed AS (
    SELECT cl.course_id, c.user_id, c.lesson_id
    FROM lesson_completion(NULL, COALESCE((SELECT array_agg(id) FROM courses_ok), '{}'::UUID[])) c
    JOIN course_lessons cl ON cl.lesson_id = c.lesson_id
    WHERE c.complete AND cl.published_version_id IS NOT NULL
  ),
  takes AS (
    SELECT s.course_id, s.user_id, s.enrolment_id, s.lesson_id, s.submitted_at,
           (f.published_at IS NOT NULL) AS answered,
           -- 133: a voice exercise is AI only (114), never a review slot.
           _voice_take_is_exercise(s.lesson_version_id, s.block_id) AS exercise
    FROM voice_submissions s
    JOIN courses_ok co ON co.id = s.course_id
    LEFT JOIN voice_feedback f ON f.submission_id = s.id
  ),
  enrolments AS (
    SELECT r.course_id, e.user_id, e.id AS enrolment_id, e.tier, e.revoked_at,
           r.id AS run_id, r.title AS run_title, r.starts_at
    FROM run_enrolments e
    JOIN course_runs r ON r.id = e.run_id
    JOIN courses_ok co ON co.id = r.course_id
  ),
  learners AS (
    SELECT course_id, user_id FROM enrolments
    UNION SELECT course_id, user_id FROM opens
    UNION SELECT course_id, user_id FROM attempts
    UNION SELECT course_id, user_id FROM takes
    UNION SELECT sa.course_id, sa.user_id
          FROM signup_acquisitions sa JOIN courses_ok co ON co.id = sa.course_id
  ),
  activity AS (
    SELECT ln.course_id, ln.user_id,
      (SELECT count(*) FROM (
         SELECT lesson_id FROM opens o WHERE o.course_id = ln.course_id AND o.user_id = ln.user_id
         UNION
         SELECT lesson_id FROM attempts a WHERE a.course_id = ln.course_id AND a.user_id = ln.user_id
         UNION
         SELECT lesson_id FROM takes t WHERE t.course_id = ln.course_id AND t.user_id = ln.user_id
       ) x)::INTEGER AS lessons_opened,
      (SELECT count(*) FROM completed cp
        WHERE cp.course_id = ln.course_id AND cp.user_id = ln.user_id)::INTEGER AS lessons_completed,
      GREATEST(
        (SELECT max(o.at) FROM opens o WHERE o.course_id = ln.course_id AND o.user_id = ln.user_id),
        (SELECT max(a.at) FROM attempts a WHERE a.course_id = ln.course_id AND a.user_id = ln.user_id),
        (SELECT max(t.submitted_at) FROM takes t WHERE t.course_id = ln.course_id AND t.user_id = ln.user_id)
      ) AS last_activity_at
    FROM learners ln
  )
  SELECT
    co.id, co.title,
    ln.user_id, learner_contact_label(ln.user_id),
    en.enrolment_id, en.run_id, en.run_title, en.starts_at, en.tier, en.revoked_at,
    inv.invitee_name, inv.invitee_contact,
    sa.source, sa.course_id, ac.title,
    (SELECT count(*) FROM course_lessons cl
      WHERE cl.course_id = co.id AND cl.published_version_id IS NOT NULL)::INTEGER,
    act.lessons_opened, act.lessons_completed, act.last_activity_at,
    -- 133: exercise takes are left out of both counts.
    COALESCE((SELECT count(*) FROM takes t WHERE t.enrolment_id = en.enrolment_id AND NOT t.exercise), 0)::INTEGER,
    COALESCE((SELECT count(*) FROM takes t WHERE t.enrolment_id = en.enrolment_id AND NOT t.exercise AND t.answered), 0)::INTEGER
  FROM learners ln
  JOIN courses_ok co ON co.id = ln.course_id
  JOIN profiles p    ON p.id = ln.user_id AND p.deleted_at IS NULL
  JOIN auth.users u  ON u.id = ln.user_id
  JOIN activity act  ON act.course_id = ln.course_id AND act.user_id = ln.user_id
  LEFT JOIN enrolments en ON en.course_id = ln.course_id AND en.user_id = ln.user_id
  LEFT JOIN LATERAL (
    SELECT i.invitee_name, i.invitee_contact
    FROM run_invites i
    WHERE i.enrolment_id = en.enrolment_id
    ORDER BY i.claimed_at DESC NULLS LAST
    LIMIT 1
  ) inv ON TRUE
  -- The acquisition is shown when it names no course or a course the
  -- caller edits: that the learner signed up from a course someone else
  -- edits is not this course's data (0116 Decision 3).
  LEFT JOIN signup_acquisitions sa
    ON sa.user_id = ln.user_id
   AND (sa.course_id IS NULL OR can_edit_course(sa.course_id, (SELECT uid FROM me)))
  LEFT JOIN courses ac ON ac.id = sa.course_id
  WHERE (p_run_id IS NULL OR en.run_id = p_run_id)
  ORDER BY act.last_activity_at DESC NULLS LAST, learner_contact_label(ln.user_id), en.starts_at;
$$;

REVOKE ALL ON FUNCTION learner_roster(UUID, UUID) FROM public, anon;
GRANT EXECUTE ON FUNCTION learner_roster(UUID, UUID) TO authenticated;


-- == 2. learner_lessons (re-emitted from 075) ==========================
CREATE OR REPLACE FUNCTION learner_lessons(p_user_id UUID)
RETURNS TABLE (
  course_id           UUID,
  course_title        TEXT,
  lesson_id           UUID,
  lesson_title        TEXT,
  lesson_ordinal      INTEGER,
  week                INTEGER,
  lesson_listed       BOOLEAN,
  opened              BOOLEAN,
  first_opened_at     TIMESTAMPTZ,
  last_opened_at      TIMESTAMPTZ,
  first_completed_at  TIMESTAMPTZ,
  last_completed_at   TIMESTAMPTZ,
  voices_sent         INTEGER,
  voices_answered     INTEGER,
  last_activity_at    TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH me AS (SELECT auth.uid() AS uid),
  learner AS (
    SELECT p.id FROM profiles p WHERE p.id = p_user_id AND p.deleted_at IS NULL
  ),
  courses_ok AS (
    SELECT c.id, c.title
    FROM courses c, me
    WHERE can_edit_course(c.id, me.uid)
  ),
  opens AS (
    SELECT o.lesson_id, o.first_opened_at, o.last_opened_at
    FROM lesson_opens o
    JOIN learner ON learner.id = o.user_id
  ),
  attempts AS (
    SELECT v.lesson_id, min(a.created_at) AS first_at, max(a.created_at) AS last_at
    FROM lesson_attempts a
    JOIN learner ON learner.id = a.user_id
    JOIN lesson_versions v ON v.id = a.lesson_version_id
    GROUP BY v.lesson_id
  ),
  takes AS (
    SELECT s.lesson_id,
           -- 133: a voice exercise is AI only (114): out of sent and answered,
           -- still an open lesson and a last activity.
           count(*) FILTER (WHERE NOT _voice_take_is_exercise(s.lesson_version_id, s.block_id))::INTEGER AS sent,
           count(*) FILTER (WHERE f.published_at IS NOT NULL
                              AND NOT _voice_take_is_exercise(s.lesson_version_id, s.block_id))::INTEGER AS answered,
           max(s.submitted_at) AS last_at
    FROM voice_submissions s
    JOIN learner ON learner.id = s.user_id
    LEFT JOIN voice_feedback f ON f.submission_id = s.id
    GROUP BY s.lesson_id
  ),
  completion AS (
    SELECT c.lesson_id, c.completed_first_at, c.completed_last_at
    FROM lesson_completion(p_user_id, COALESCE((SELECT array_agg(id) FROM courses_ok), '{}'::UUID[])) c
    JOIN learner ON learner.id = c.user_id
    WHERE c.complete
  ),
  -- 063's learner definition, for this one user: an enrolment (revoked or
  -- not), an open, an attempt, a take, or a signup acquisition in the course.
  learner_courses AS (
    SELECT r.course_id FROM run_enrolments e
      JOIN course_runs r ON r.id = e.run_id
      JOIN learner ON learner.id = e.user_id
    UNION SELECT l.course_id FROM opens    x JOIN lessons l ON l.id = x.lesson_id
    UNION SELECT l.course_id FROM attempts x JOIN lessons l ON l.id = x.lesson_id
    UNION SELECT l.course_id FROM takes    x JOIN lessons l ON l.id = x.lesson_id
    UNION SELECT sa.course_id FROM signup_acquisitions sa
      JOIN learner ON learner.id = sa.user_id
      WHERE sa.course_id IS NOT NULL
  )
  SELECT
    co.id, co.title,
    l.id, l.title, l.ordinal, l.week,
    (l.published_version_id IS NOT NULL AND l.archived_at IS NULL),
    (o.lesson_id IS NOT NULL OR a.lesson_id IS NOT NULL OR t.lesson_id IS NOT NULL),
    o.first_opened_at, o.last_opened_at,
    cp.completed_first_at, cp.completed_last_at,
    COALESCE(t.sent, 0), COALESCE(t.answered, 0),
    GREATEST(o.last_opened_at, a.last_at, t.last_at)
  FROM courses_ok co
  JOIN learner_courses lc ON lc.course_id = co.id
  JOIN lessons l ON l.course_id = co.id
  LEFT JOIN opens o    ON o.lesson_id = l.id
  LEFT JOIN attempts a ON a.lesson_id = l.id
  LEFT JOIN completion cp ON cp.lesson_id = l.id
  LEFT JOIN takes t    ON t.lesson_id = l.id
  WHERE (l.published_version_id IS NOT NULL AND l.archived_at IS NULL)
     OR o.lesson_id IS NOT NULL OR a.lesson_id IS NOT NULL OR t.lesson_id IS NOT NULL
  ORDER BY co.title, co.id, l.ordinal;
$$;

REVOKE ALL ON FUNCTION learner_lessons(UUID) FROM public, anon;
GRANT EXECUTE ON FUNCTION learner_lessons(UUID) TO authenticated;


-- == 3. learner_recordings (re-emitted from 064, one column added) =====
-- 133: the return type changes, so drop and create (same transaction).
DROP FUNCTION IF EXISTS learner_recordings(UUID);

CREATE FUNCTION learner_recordings(p_user_id UUID)
RETURNS TABLE (
  submission_id          UUID,
  course_id              UUID,
  course_title           TEXT,
  enrolment_id           UUID,
  enrolment_revoked_at   TIMESTAMPTZ,
  run_id                 UUID,
  run_title              TEXT,
  run_starts_at          TIMESTAMPTZ,
  lesson_id              UUID,
  lesson_title           TEXT,
  lesson_ordinal         INTEGER,
  week                   INTEGER,
  block_id               TEXT,
  block_prompt           JSONB,
  block_compare          TEXT,
  submitted_at           TIMESTAMPTZ,
  recording_removed      BOOLEAN,
  feedback_body          JSONB,
  feedback_updated_at    TIMESTAMPTZ,
  feedback_published_at  TIMESTAMPTZ,
  single_check           BOOLEAN       -- 133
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
    WHERE can_edit_course(c.id, me.uid)
  )
  SELECT
    s.id, co.id, co.title,
    e.id, e.revoked_at,
    r.id, r.title, r.starts_at,
    l.id, l.title, l.ordinal, l.week,
    s.block_id,
    ob.block->'prompt',
    ob.block->>'compare',
    s.submitted_at,
    (s.object_name IS NULL),
    f.body, f.updated_at, f.published_at,
    -- 133: 114's rule, read from the block of the take's own version.
    ((ob.block->>'singleCheck') IS NOT DISTINCT FROM 'true')
  FROM voice_submissions s
  JOIN profiles p      ON p.id = s.user_id AND p.deleted_at IS NULL
  JOIN courses_ok co   ON co.id = s.course_id
  JOIN run_enrolments e ON e.id = s.enrolment_id
  JOIN course_runs r   ON r.id = e.run_id
  JOIN lessons l       ON l.id = s.lesson_id
  LEFT JOIN LATERAL (
    SELECT b AS block
    FROM lesson_versions v
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(v.document) = 'array' THEN v.document ELSE '[]'::jsonb END
    ) b
    WHERE v.id = s.lesson_version_id AND b->>'id' = s.block_id
    LIMIT 1
  ) ob ON TRUE
  LEFT JOIN voice_feedback f ON f.submission_id = s.id
  WHERE s.user_id = p_user_id
  ORDER BY co.title, co.id, r.starts_at, l.ordinal, s.block_id;
$$;

REVOKE ALL ON FUNCTION learner_recordings(UUID) FROM public, anon;
GRANT EXECUTE ON FUNCTION learner_recordings(UUID) TO authenticated;

COMMIT;
