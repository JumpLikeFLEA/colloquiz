-- ============================================================
-- 141_notebook_said_retired.sql — VOC-012 (#420, docs/decisions/0331 rulings 2 and 3)
--
-- Phrases said out loud are retired from the notebook. Vocabulary (136) is where a learner keeps
-- words now; a said row was copied from the AI analysis without the learner choosing it.
--   1. _notebook_copy re-emitted from 123's body with the said INSERT removed. Fixes, summaries,
--      the off-task stamp (115) and notebook_copied_at are 123's, line for line.
--   2. linked_student_notebook re-emitted from 112's body with `e.kind IN ('said', 'fix')` made
--      `e.kind = 'fix'`: a linked teacher sees fixes and summaries only, decided here in SQL
--      (0244), in the same 0244 scope otherwise.
--   3. The existing said rows are deleted, with the count printed before and after (0331 Phase 1
--      counted 22 on hosted on 2026-12-18; re-probed at the gate).
-- The kind CHECK keeps 'said' (owner, 2026-12-20, VOC-012 plan): the table is not changed here,
-- and notebook_delete_entry (112) and the readers still branch on it until VOC-006 retires it.
--
-- Print rule (scripts/board/backlog.mjs, M3 section header), at write time and again before
-- commit:
--   latest migration before this one        -> 140_studio_course_words_mark_checked.sql
--   latest body of the account-delete RPC   -> 136_vocabulary.sql (not re-emitted: it deletes
--                                              every notebook_entries row of the user whatever
--                                              its kind, so no said row changes what it does)
-- Re-emitted bodies: _notebook_copy (123), linked_student_notebook (112; 113 did not re-emit it).
-- REQUIRES 112 (notebook_entries, notebook_summaries, _notebook_text, _notebook_int,
-- _notebook_item_ok, _notebook_points, _teacher_readable_lessons, _is_teacher, _teacher_linked),
-- 115 (taskFit), 123 (notebook_entries.explanation).
--
-- DESTRUCTIVE: deletes every notebook_entries row with kind = 'said' (gate item 4: the owner's
-- word for this file, 2026-12-20, with a read-only copy of the rows saved outside the repo
-- before the hosted apply). Safe to re-apply: CREATE OR REPLACE, and the DELETE then finds 0.
-- ============================================================

BEGIN;

-- Copies one done, shown, not yet copied analysis. TRUE when it copied; FALSE for an off-task
-- take (stamped, nothing copied, 115). Raises when the stored
-- result does not read as an analysis (parseStoredAnalysis returns null), and lets any other
-- error out: callers run it in a subtransaction. 141: no said rows.
CREATE OR REPLACE FUNCTION _notebook_copy(p_submission_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_s        voice_submissions%ROWTYPE;
  v_a        voice_analyses%ROWTYPE;
  v_course   TEXT;
  v_lesson   TEXT;
  v_kind     TEXT;
  v_main     NUMERIC;
  v_compares BOOLEAN;
BEGIN
  SELECT * INTO v_s FROM voice_submissions WHERE id = p_submission_id FOR KEY SHARE;
  IF NOT FOUND THEN RETURN FALSE; END IF;
  SELECT * INTO v_a FROM voice_analyses
  WHERE submission_id = p_submission_id
    AND status = 'done' AND hidden_at IS NULL AND notebook_copied_at IS NULL
  FOR UPDATE;
  IF NOT FOUND THEN RETURN FALSE; END IF;

  IF jsonb_typeof(v_a.result) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'notebook: the stored result is not an analysis';
  END IF;
  v_kind := _notebook_text(v_a.result->'kind');
  IF v_kind IS NULL OR v_kind NOT IN ('first', 'final', 'interim') THEN
    RAISE EXCEPTION 'notebook: the stored result has no kind';
  END IF;
  -- 0262: an off-task take has nothing to keep. Stamped, so it is never picked again.
  IF _notebook_text(v_a.result->'taskFit') = 'off_task' THEN
    UPDATE voice_analyses SET notebook_copied_at = now() WHERE submission_id = p_submission_id;
    RETURN FALSE;
  END IF;

  v_compares := v_kind IN ('final', 'interim');
  v_main     := _notebook_int(v_a.result->'mainError');

  SELECT c.title INTO v_course FROM courses c WHERE c.id = v_s.course_id;
  SELECT l.title INTO v_lesson FROM lessons l WHERE l.id = v_s.lesson_id;

  -- 141 (0331 ruling 2): expressionsUsed is no longer copied as said rows.

  -- mainError indexes the well-formed errors (parseStored.ts drops the others first), and the
  -- one it names must point at its words. 123: the explanation comes too, capped at 600.
  INSERT INTO notebook_entries (user_id, kind, submission_id, course_id, lesson_id, course_title,
                                lesson_title, quote, correction, explanation, created_at, updated_at)
  SELECT v_s.user_id, 'fix', v_s.id, v_s.course_id, v_s.lesson_id, v_course, v_lesson,
         e->>'quote', e->>'correction', left(NULLIF(btrim(e->>'explanation'), ''), 600),
         v_s.submitted_at, v_s.submitted_at
  FROM (
    SELECT e, row_number() OVER (ORDER BY n) - 1 AS i
    FROM jsonb_array_elements(
           CASE WHEN jsonb_typeof(v_a.result->'errors') = 'array'
                THEN v_a.result->'errors' ELSE '[]'::jsonb END
         ) WITH ORDINALITY x(e, n)
    WHERE CASE WHEN _notebook_item_ok(e)
                    AND jsonb_typeof(e->'correction') = 'string'
                    AND jsonb_typeof(e->'explanation') = 'string'
                    AND jsonb_typeof(e->'category') = 'string'
               THEN e->>'category' IN ('grammar', 'vocabulary', 'word_order', 'collocation', 'other')
               ELSE FALSE END
  ) ok
  WHERE ok.i = v_main AND _notebook_points(v_a.transcript, ok.e);

  INSERT INTO notebook_summaries (submission_id, user_id, course_id, lesson_id, course_title,
                                  lesson_title, kind, summary, next_step, goal, taken_at,
                                  baseline_lesson_id)
  VALUES (
    v_s.id, v_s.user_id, v_s.course_id, v_s.lesson_id, v_course, v_lesson, v_kind,
    COALESCE(_notebook_text(v_a.result->'summary'), ''),
    CASE WHEN v_compares THEN _notebook_text(v_a.result->'nextStep') END,
    CASE WHEN NOT v_compares THEN _notebook_text(v_a.result->'goal') END,
    v_s.submitted_at,
    CASE WHEN v_compares THEN
      (SELECT b.lesson_id FROM voice_submissions b WHERE b.id = v_a.baseline_submission_id)
    END
  );

  UPDATE voice_analyses SET notebook_copied_at = now() WHERE submission_id = p_submission_id;
  RETURN TRUE;
END;
$$;
REVOKE ALL ON FUNCTION _notebook_copy(UUID) FROM PUBLIC, anon, authenticated;

-- The linked teacher's view (0236 section 5, pick 2; 0244): copied fixes and summaries only, per
-- readable lesson. 141: no said rows. A final or interim summary also needs its baseline's
-- lesson, stored and readable. What is not returned leaves nothing behind.
CREATE OR REPLACE FUNCTION linked_student_notebook(p_student UUID)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH ok AS MATERIALIZED (
    SELECT rl.lesson_id
    FROM _teacher_readable_lessons((SELECT auth.uid()), p_student) rl
    WHERE _is_teacher((SELECT auth.uid()))
      AND _teacher_linked((SELECT auth.uid()), p_student)
      AND EXISTS (SELECT 1 FROM profiles p WHERE p.id = p_student AND p.deleted_at IS NULL)
  )
  SELECT jsonb_build_object(
    'entries', COALESCE((
      SELECT jsonb_agg(to_jsonb(e) - 'user_id' - 'submission_id' - 'note' ORDER BY e.created_at DESC, e.id)
      FROM notebook_entries e
      WHERE e.user_id = p_student
        AND e.submission_id IS NOT NULL
        AND e.kind = 'fix'
        AND e.lesson_id IN (SELECT lesson_id FROM ok)), '[]'::jsonb),
    'summaries', COALESCE((
      SELECT jsonb_agg(to_jsonb(s) - 'user_id' - 'submission_id' - 'baseline_lesson_id'
                       ORDER BY s.taken_at DESC, s.submission_id)
      FROM notebook_summaries s
      WHERE s.user_id = p_student
        AND s.lesson_id IN (SELECT lesson_id FROM ok)
        AND (s.kind = 'first' OR s.baseline_lesson_id IN (SELECT lesson_id FROM ok))), '[]'::jsonb)
  );
$$;
REVOKE ALL ON FUNCTION linked_student_notebook(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION linked_student_notebook(UUID) TO authenticated;

-- The existing said rows, counted before and after.
DO $$
DECLARE
  v_before BIGINT;
  v_deleted BIGINT;
  v_after BIGINT;
BEGIN
  SELECT count(*) INTO v_before FROM notebook_entries WHERE kind = 'said';
  DELETE FROM notebook_entries WHERE kind = 'said';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  SELECT count(*) INTO v_after FROM notebook_entries WHERE kind = 'said';
  RAISE NOTICE '141: said rows before %, deleted %, after %', v_before, v_deleted, v_after;
  IF v_after <> 0 OR v_deleted <> v_before THEN
    RAISE EXCEPTION '141: said rows left behind (before %, deleted %, after %)', v_before, v_deleted, v_after;
  END IF;
END;
$$;

COMMIT;
