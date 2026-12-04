-- ============================================================
-- 121_lesson_open_race.sql
--
-- record_lesson_open (056, its only definition) re-emitted verbatim except one
-- line: the upsert's conflict branch now writes
--   last_opened_at = GREATEST(lesson_opens.last_opened_at, NOW())
-- instead of NOW(). OPS-055 (#367); decision: docs/decisions/0286.
--
-- The bug. lesson_opens has CHECK (last_opened_at >= first_opened_at), and
-- NOW() is the transaction's START time. Two overlapping calls for a lesson
-- the user has never opened: A starts at T1, B at T2 > T1; B inserts the row
-- (first_opened_at = T2) and commits; A's upsert then hits the conflict and
-- writes last_opened_at = T1 < T2, violating the check. Reproduced on the
-- local stack on 2026-12-04 (session A: begin; pg_sleep(2); upsert; commit;
-- session B: the same upsert 0.7 s later): A failed with "Failing row
-- contains (1, 2026-12-04 13:03:07.130125+00, 2026-12-04 13:03:06.381352+00)".
-- With GREATEST both calls committed. In dev, React Strict Mode mounts
-- LessonPlayer twice, which sends two overlapping calls on a first open; the
-- dev server logged the violation from recordLessonOpen
-- (lib/lessonPlayer/lessonOpen.ts). Nothing was lost: the other call records
-- the open, and the player only logs the error.
--
-- Print rule (scripts/board/backlog.mjs, M3 section header), at write time:
--   latest migration before this one        -> 120_no_truncate_grants.sql
--   latest body of the account-delete RPC   -> 112_notebook.sql (not touched)
--
-- No table change, no row changed. Safe to re-apply.
-- ============================================================

BEGIN;

CREATE OR REPLACE FUNCTION record_lesson_open(p_lesson_version_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me        UUID := auth.uid();
  v_lesson_id UUID;
BEGIN
  IF v_me IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'unauthenticated');
  END IF;

  SELECT lesson_id INTO v_lesson_id
  FROM lesson_versions WHERE id = p_lesson_version_id;

  IF v_lesson_id IS NULL OR NOT can_read_lesson(v_lesson_id) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_readable');
  END IF;

  INSERT INTO lesson_opens (user_id, lesson_id)
  VALUES (v_me, v_lesson_id)
  ON CONFLICT (user_id, lesson_id)
    -- 121: never earlier than what is stored. A concurrent call that started
    -- before the row's insert has an older NOW() (transaction start time).
    DO UPDATE SET last_opened_at = GREATEST(lesson_opens.last_opened_at, NOW());

  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION record_lesson_open(UUID) FROM public, anon;
GRANT EXECUTE ON FUNCTION record_lesson_open(UUID) TO authenticated;

COMMIT;
