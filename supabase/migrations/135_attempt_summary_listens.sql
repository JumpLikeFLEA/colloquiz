-- ============================================================
-- 135_attempt_summary_listens.sql
--
-- PROG-027 (#390), docs/decisions/0330: a lesson with a clip listened is
-- STARTED in the learner's course summary. get_course_attempt_summary
-- re-emitted from 075 (its latest body; 128 changed lesson_completion only).
--
-- Print rule (scripts/board/backlog.mjs, M3 section header), at write time
-- and again before commit:
--   latest migration before this one        -> 134_admin_sales_functions.sql
--   latest body of the account-delete RPC   -> 131_lava_payments.sql (not touched)
-- REQUIRES 075 (lesson_completion, get_course_attempt_summary), 126
-- (lesson_listens, _audio_block_ids), 128 (lesson_completion with clips).
--
-- Before: a row only when the lesson is complete or has an exercise answered
-- (0311 "Observations for PLAY-027"). An audio-only lesson with 1 of 2 clips
-- heard had no row, so the course page could not show it as started.
--
-- Now also: a row when the caller has listened to a clip of the lesson, on
-- any version whose OWN document holds that clip (the matching 128's
-- lesson_completion uses, so a listen on a block that is no clip of its
-- version does not count). Completeness is untouched: complete, best_percent
-- and exercises_answered / exercises_total still come from lesson_completion()
-- alone, and the exercises_* columns keep counting exercises only (0310
-- Decision 6). A row now means "started"; the TS callers read it that way.
--
-- The result row is unchanged, so CREATE OR REPLACE suffices. Grants are
-- restated as 075 had them. No table change, no row changed. Safe to re-apply.
-- ============================================================

BEGIN;

CREATE OR REPLACE FUNCTION get_course_attempt_summary(p_course_id UUID)
RETURNS TABLE(
  lesson_slug        TEXT,
  best_percent       INT,
  complete           BOOLEAN,
  exercises_answered INT,
  exercises_total    INT
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  WITH me AS (SELECT auth.uid() AS uid WHERE auth.uid() IS NOT NULL)
  SELECT l.slug, c.best_percent, c.complete, c.exercises_answered, c.exercises_total
  FROM me
  CROSS JOIN LATERAL lesson_completion(me.uid, ARRAY[p_course_id]) c
  JOIN lessons l ON l.id = c.lesson_id
  WHERE l.course_id = p_course_id
    AND (c.complete
         OR c.exercises_answered > 0
         -- 135: a clip of the lesson listened, on a version that holds it.
         OR EXISTS (
           SELECT 1
           FROM lesson_listens ll
           JOIN lesson_versions v ON v.id = ll.lesson_version_id
           WHERE ll.user_id = me.uid
             AND v.lesson_id = l.id
             AND ll.block_id IN (SELECT a.block_id FROM _audio_block_ids(v.document) a(block_id))
         ));
$$;

REVOKE ALL ON FUNCTION get_course_attempt_summary(UUID) FROM public, anon;
GRANT EXECUTE ON FUNCTION get_course_attempt_summary(UUID) TO authenticated;

COMMIT;
