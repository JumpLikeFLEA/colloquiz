-- ============================================================
-- 130_writing_checks_editor_read.sql
--
-- docs/decisions/0314 Decisions 2-4: a course's editors read the finished AI
-- writing checks made on it, for Studio's Reviews › "AI · writing" tab. The
-- voice rule (096 "voice_analyses: editor read"): can_edit_course, admins
-- included; a linked teacher who does not edit the course reads nothing.
--
-- Privacy: policy 1.17 told learners nobody else reads a check. 1.18 changes
-- that and MUST be published before this file is applied to hosted. Checks
-- made before this file was applied stay the learner's alone: the policy only
-- admits rows created at or after _writing_checks_author_cutoff(), a
-- timestamp fixed when this file is FIRST applied (0314 Decision 3).
--
-- Print rule (scripts/board/backlog.mjs, M3 section header), at write time
-- and again before commit:
--   latest migration before this one        -> 129_writing_checks.sql
--   latest body of the account-delete RPC   -> 129_writing_checks.sql
-- Re-emitted bodies: none. delete_my_account is unchanged: no new data.
-- REQUIRES 029 (can_edit_course), 129 (writing_checks and its column grant).
--
-- ── 1. _writing_checks_author_cutoff() ─────────────────────────────
-- Created once, by a DO block, with the apply time as a literal. A re-apply
-- finds it and leaves it alone, so re-applying never moves the cutoff and
-- never exposes an older check.
--
-- ── 2. "writing_checks: editor read" ────────────────────────────────────
-- SELECT only, status 'done' only (a pending or failed check gives the author
-- nothing), created at or after the cutoff. The column grant of 129 is
-- unchanged, so an editor reads the owner's columns and never usage, failure
-- or lease_until. No write path: authors cannot hide or change a check.
--
-- Not destructive: one function and one policy. Safe to re-apply.
-- ============================================================

BEGIN;

-- == 1. The cutoff ========================================================
DO $do$
BEGIN
  IF to_regprocedure('public._writing_checks_author_cutoff()') IS NULL THEN
    EXECUTE format(
      'CREATE FUNCTION public._writing_checks_author_cutoff() RETURNS TIMESTAMPTZ '
      'LANGUAGE sql IMMUTABLE SET search_path = public AS $f$ SELECT %L::timestamptz $f$',
      now());
  END IF;
END;
$do$;

COMMENT ON FUNCTION _writing_checks_author_cutoff() IS
  'docs/decisions/0314: course editors read only the writing checks created at or after this '
  'moment (when migration 130 was first applied, after privacy policy 1.18). Never move it earlier.';

REVOKE ALL ON FUNCTION _writing_checks_author_cutoff() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION _writing_checks_author_cutoff() TO authenticated;

-- == 2. The editor policy =================================================
DROP POLICY IF EXISTS "writing_checks: editor read" ON writing_checks;
CREATE POLICY "writing_checks: editor read"
  ON writing_checks FOR SELECT
  TO authenticated
  USING (
    status = 'done'
    AND created_at >= _writing_checks_author_cutoff()
    AND can_edit_course(course_id, (SELECT auth.uid()))
  );

COMMIT;
