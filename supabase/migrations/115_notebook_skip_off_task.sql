-- 115: the notebook keeps nothing from an off-task take (docs/decisions/0262 Decision 1).
--
-- first-v3 judges whether a take answers its task (`task_fit`, stored as result.taskFit). An
-- `off_task` result already stores no expressions and no errors (validate.ts), so 112's copy would
-- add no phrase and no fix; it would still add the summary, which here only says the recording does
-- not answer the task. This re-emits _notebook_copy from 112 with one change: an off-task result is
-- stamped copied and copies nothing, so neither the copy at finish nor _notebook_copy_missing ever
-- picks it again. Every other line is 112's. Rows with no taskFit (every row before first-v3, every
-- final and interim) are unchanged.
--
-- Not destructive: CREATE OR REPLACE of one function, no table, column or row change. Safe to
-- re-apply.

-- Copies one done, shown, not yet copied analysis. TRUE when it copied; FALSE for an off-task
-- take (stamped, nothing copied, 115). Raises when the stored
-- result does not read as an analysis (parseStoredAnalysis returns null), and lets any other
-- error out: callers run it in a subtransaction.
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

  INSERT INTO notebook_entries (user_id, kind, submission_id, course_id, lesson_id, course_title,
                                lesson_title, phrase, quote, exact, created_at, updated_at)
  SELECT v_s.user_id, 'said', v_s.id, v_s.course_id, v_s.lesson_id, v_course, v_lesson,
         e->>'expression', e->>'quote', (e->>'exact')::boolean, v_s.submitted_at, v_s.submitted_at
  FROM jsonb_array_elements(
         CASE WHEN jsonb_typeof(v_a.result->'expressionsUsed') = 'array'
              THEN v_a.result->'expressionsUsed' ELSE '[]'::jsonb END
       ) WITH ORDINALITY x(e, n)
  WHERE CASE WHEN _notebook_item_ok(e)
                  AND jsonb_typeof(e->'expression') = 'string'
                  AND jsonb_typeof(e->'exact') = 'boolean'
             THEN _notebook_points(v_a.transcript, e) ELSE FALSE END
  ORDER BY n;

  -- mainError indexes the well-formed errors (parseStored.ts drops the others first), and the
  -- one it names must point at its words.
  INSERT INTO notebook_entries (user_id, kind, submission_id, course_id, lesson_id, course_title,
                                lesson_title, quote, correction, created_at, updated_at)
  SELECT v_s.user_id, 'fix', v_s.id, v_s.course_id, v_s.lesson_id, v_course, v_lesson,
         e->>'quote', e->>'correction', v_s.submitted_at, v_s.submitted_at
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
