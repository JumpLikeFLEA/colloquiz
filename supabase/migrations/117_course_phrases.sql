-- ============================================================
-- 117_course_phrases.sql
--
-- Ad hoc (owner, 2026-12-01, docs/decisions/0277): a course's "signature
-- phrases", the short English lines a learner can say after the course. The
-- landing's talking-dino block and the secret dino game read them; a course
-- with none simply does not appear there.
--
-- Print rule (scripts/board/backlog.mjs, M3 section header), at write time
-- and again before commit:
--   latest migration before this one        -> 116_topics.sql
--   latest body of the account-delete RPC   -> 112_notebook.sql
-- delete_my_account is NOT re-emitted: the new table has no user column.
-- Nothing is re-emitted. duplicate_course (107) does not copy phrases (0277):
-- a copy is a draft, and its author writes its own.
-- REQUIRES: courses (041), can_edit_course (029), _studio_can_write (083).
--
-- ── 1. course_phrases ───────────────────────────────────────────────────
-- One row per (course, position). text_en is stored trimmed, 1–80
-- characters, one line. chip_label is an optional short label for the
-- landing's chip, trimmed, 1–24 characters. Deleting a course deletes its
-- phrases.
--
-- ── 2. Reads ────────────────────────────────────────────────────────────
-- SELECT to anon and authenticated through an EXISTS on courses, which is
-- itself under RLS for the caller (116's course_topics policy): a visitor
-- reads a published course's phrases, an editor also a draft's. Supabase's
-- default privileges grant ALL on a new public table, so REVOKE ALL first.
-- No INSERT, UPDATE or DELETE grant: writes go only through the function.
--
-- ── 3. set_course_phrases(course, phrases) ──────────────────────────────
-- p_phrases is a JSON array of {"text": "...", "label": "..." | null}, in
-- order, 0–5 items. can_edit_course AND _studio_can_write, written out here
-- so 083's coverage guard counts it (51 guarded functions). The course row is
-- locked, then the course's phrases become exactly the given list. Refusals
-- return {ok:false, error}: forbidden, course_not_found, invalid_shape,
-- too_many, empty, too_long, label_too_long, duplicate.
--
-- Not destructive: a new table and a new function. No existing row is
-- updated or deleted.
--
-- Safe to re-apply: IF NOT EXISTS, DROP POLICY IF EXISTS then CREATE,
-- CREATE OR REPLACE.
-- ============================================================

BEGIN;

-- ── 1. course_phrases ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS course_phrases (
  course_id  UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  position   SMALLINT NOT NULL CHECK (position BETWEEN 1 AND 5),
  text_en    TEXT NOT NULL
             CHECK (text_en = btrim(text_en) AND char_length(text_en) BETWEEN 1 AND 80
                    AND text_en !~ '[\r\n]'),
  chip_label TEXT
             CHECK (chip_label IS NULL OR (chip_label = btrim(chip_label)
                    AND char_length(chip_label) BETWEEN 1 AND 24 AND chip_label !~ '[\r\n]')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (course_id, position)
);

-- ── 2. Reads ────────────────────────────────────────────────────────────
ALTER TABLE course_phrases ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE course_phrases FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE course_phrases TO anon, authenticated;

DROP POLICY IF EXISTS "course_phrases: read with the course" ON course_phrases;
CREATE POLICY "course_phrases: read with the course"
  ON course_phrases FOR SELECT
  USING (EXISTS (SELECT 1 FROM courses c WHERE c.id = course_phrases.course_id));

-- ── 3. set_course_phrases ───────────────────────────────────────────────
CREATE OR REPLACE FUNCTION set_course_phrases(p_course_id UUID, p_phrases JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me    UUID := auth.uid();
  v_item  JSONB;
  v_text  TEXT;
  v_label TEXT;
  v_seen  TEXT[] := '{}';
  v_rows  JSONB := '[]'::jsonb;
  v_pos   INTEGER := 0;
BEGIN
  IF v_me IS NULL OR NOT _studio_can_write(v_me)
     OR p_course_id IS NULL OR NOT can_edit_course(p_course_id, v_me) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;

  PERFORM 1 FROM courses WHERE id = p_course_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'course_not_found');
  END IF;

  IF p_phrases IS NULL OR jsonb_typeof(p_phrases) <> 'array' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_shape');
  END IF;
  IF jsonb_array_length(p_phrases) > 5 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'too_many');
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_phrases) LOOP
    v_pos := v_pos + 1;
    IF jsonb_typeof(v_item) <> 'object' OR jsonb_typeof(v_item -> 'text') IS DISTINCT FROM 'string'
       OR (v_item ? 'label' AND jsonb_typeof(v_item -> 'label') NOT IN ('string', 'null')) THEN
      RETURN jsonb_build_object('ok', false, 'error', 'invalid_shape', 'position', v_pos);
    END IF;

    v_text := btrim(v_item ->> 'text');
    v_label := NULLIF(btrim(COALESCE(v_item ->> 'label', '')), '');
    IF v_text = '' THEN
      RETURN jsonb_build_object('ok', false, 'error', 'empty', 'position', v_pos);
    END IF;
    IF char_length(v_text) > 80 OR v_text ~ '[\r\n]' THEN
      RETURN jsonb_build_object('ok', false, 'error', 'too_long', 'position', v_pos);
    END IF;
    IF v_label IS NOT NULL AND (char_length(v_label) > 24 OR v_label ~ '[\r\n]') THEN
      RETURN jsonb_build_object('ok', false, 'error', 'label_too_long', 'position', v_pos);
    END IF;
    IF lower(v_text) = ANY (v_seen) THEN
      RETURN jsonb_build_object('ok', false, 'error', 'duplicate', 'position', v_pos);
    END IF;
    v_seen := v_seen || lower(v_text);
    v_rows := v_rows || jsonb_build_object('p', v_pos, 't', v_text, 'l', v_label);
  END LOOP;

  DELETE FROM course_phrases WHERE course_id = p_course_id;
  INSERT INTO course_phrases (course_id, position, text_en, chip_label)
  SELECT p_course_id, (r ->> 'p')::SMALLINT, r ->> 't', r ->> 'l'
    FROM jsonb_array_elements(v_rows) AS r;

  RETURN jsonb_build_object('ok', true, 'count', v_pos);
END;
$$;

REVOKE ALL ON FUNCTION set_course_phrases(UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_course_phrases(UUID, JSONB) TO authenticated;

COMMIT;
