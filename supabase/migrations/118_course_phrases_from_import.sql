-- ============================================================
-- 118_course_phrases_from_import.sql
--
-- Ad hoc (owner, 2026-12-02, docs/decisions/0279): a course's signature phrases
-- (117, docs/decisions/0277) are no longer typed in Studio. They are written as
-- part of the course import: by the session that imports a course file
-- (scripts/import-lesson.ts, the `phrases` field) and by the in-app import's
-- plan step. Every course carries 4 or 5.
--
-- Print rule (scripts/board/backlog.mjs, M3 section header), at write time
-- and again before commit:
--   latest migration before this one        -> 117_course_phrases.sql
--   latest body of the account-delete RPC   -> 112_notebook.sql
-- delete_my_account is NOT re-emitted: course_phrases has no user column.
-- REQUIRES: course_phrases (117), courses (041).
--
-- ── 1. set_course_phrases is dropped ────────────────────────────────────
-- Studio's manual editor is removed with it. 083's guard count drops from 51
-- to 50 (supabase/verify/083_seat_freeze.sql is updated in the same commit).
--
-- ── 2. Existing rows are deleted ────────────────────────────────────────
-- DESTRUCTIVE: DELETE FROM course_phrases. Owner's word for this file, in
-- chat on 2026-12-02 ("If there is anything in the table right now, you can
-- delete it"). They were typed by hand; the backfill writes new ones.
--
-- ── 3. replace_course_phrases(course, phrases) ──────────────────────────
-- EXECUTE for service_role only: the import script and the in-app import's
-- commit run as service role, and no user session writes phrases any more.
-- p_phrases is a JSON array of {"text": "...", "chip": "..."}, in order, 4–5
-- items. text trimmed, 1–80 characters, one line; chip trimmed, 1–24, one
-- line; no text twice (case aside). The course row is locked, then its phrases
-- become exactly the given list. Refusals return {ok:false, error[, position]}:
-- course_not_found, invalid_shape, too_few, too_many, empty, too_long,
-- chip_empty, chip_too_long, duplicate.
--
-- Safe to re-apply: DROP FUNCTION IF EXISTS, CREATE OR REPLACE; the DELETE
-- on a re-apply would delete phrases written since, so it is guarded by a
-- marker: it runs only while set_course_phrases still exists.
-- ============================================================

BEGIN;

-- ── 2. Existing rows (only on the first apply) ──────────────────────────
DO $$
BEGIN
  IF to_regprocedure('public.set_course_phrases(uuid, jsonb)') IS NOT NULL THEN
    DELETE FROM course_phrases;
  END IF;
END;
$$;

-- ── 1. The manual write path ────────────────────────────────────────────
DROP FUNCTION IF EXISTS set_course_phrases(UUID, JSONB);

-- ── 3. replace_course_phrases ───────────────────────────────────────────
CREATE OR REPLACE FUNCTION replace_course_phrases(p_course_id UUID, p_phrases JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item JSONB;
  v_text TEXT;
  v_chip TEXT;
  v_seen TEXT[] := '{}';
  v_rows JSONB := '[]'::jsonb;
  v_pos  INTEGER := 0;
BEGIN
  PERFORM 1 FROM courses WHERE id = p_course_id FOR UPDATE;
  IF p_course_id IS NULL OR NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'course_not_found');
  END IF;

  IF p_phrases IS NULL OR jsonb_typeof(p_phrases) <> 'array' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_shape');
  END IF;
  IF jsonb_array_length(p_phrases) < 4 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'too_few');
  END IF;
  IF jsonb_array_length(p_phrases) > 5 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'too_many');
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_phrases) LOOP
    v_pos := v_pos + 1;
    IF jsonb_typeof(v_item) <> 'object'
       OR jsonb_typeof(v_item -> 'text') IS DISTINCT FROM 'string'
       OR jsonb_typeof(v_item -> 'chip') IS DISTINCT FROM 'string' THEN
      RETURN jsonb_build_object('ok', false, 'error', 'invalid_shape', 'position', v_pos);
    END IF;

    v_text := btrim(v_item ->> 'text');
    v_chip := btrim(v_item ->> 'chip');
    IF v_text = '' THEN
      RETURN jsonb_build_object('ok', false, 'error', 'empty', 'position', v_pos);
    END IF;
    IF char_length(v_text) > 80 OR v_text ~ '[\r\n]' THEN
      RETURN jsonb_build_object('ok', false, 'error', 'too_long', 'position', v_pos);
    END IF;
    IF v_chip = '' THEN
      RETURN jsonb_build_object('ok', false, 'error', 'chip_empty', 'position', v_pos);
    END IF;
    IF char_length(v_chip) > 24 OR v_chip ~ '[\r\n]' THEN
      RETURN jsonb_build_object('ok', false, 'error', 'chip_too_long', 'position', v_pos);
    END IF;
    IF lower(v_text) = ANY (v_seen) THEN
      RETURN jsonb_build_object('ok', false, 'error', 'duplicate', 'position', v_pos);
    END IF;
    v_seen := v_seen || lower(v_text);
    v_rows := v_rows || jsonb_build_object('p', v_pos, 't', v_text, 'c', v_chip);
  END LOOP;

  DELETE FROM course_phrases WHERE course_id = p_course_id;
  INSERT INTO course_phrases (course_id, position, text_en, chip_label)
  SELECT p_course_id, (r ->> 'p')::SMALLINT, r ->> 't', r ->> 'c'
    FROM jsonb_array_elements(v_rows) AS r;

  RETURN jsonb_build_object('ok', true, 'count', v_pos);
END;
$$;

REVOKE ALL ON FUNCTION replace_course_phrases(UUID, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION replace_course_phrases(UUID, JSONB) TO service_role;

COMMIT;
