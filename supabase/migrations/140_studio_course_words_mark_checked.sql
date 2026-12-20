-- ============================================================
-- 140_studio_course_words_mark_checked.sql — AUTH-031 follow-up (#423, docs/decisions/0337
-- "Mark this page checked"; owner, 2026-12-20: built in the same session, no new card)
--
-- The partner checks import-drafted translations a page at a time. One write marks the words
-- she has just read as checked (edited_at), instead of one tick per word.
--
-- Rules:
--   - Editor of the course AND an active seat (_studio_can_write, 0155), like every 139 write.
--   - At most 100 ids per call (a page is 50). Ids of another course, of a deleted word, or
--     unknown, are ignored, never an error: the page may have changed under her.
--   - A word with no translation is skipped: "checked" means its translation was read and is
--     right, so it stays under "Missing translation" (the row's tick is hidden for it too).
--   - A word already checked keeps its edited_at.
--
-- Print rule (scripts/board/backlog.mjs, M3 section header), at write time and again before
-- commit:
--   latest migration before this one        -> 139_studio_course_words.sql
--   latest body of the account-delete RPC   -> 136_vocabulary.sql (not re-emitted: course_words
--                                              holds no user data)
-- Re-emitted bodies: none.
-- REQUIRES 139 (course_words.deleted_at, nullable translation), 083 (_studio_can_write),
-- 029 (can_edit_course).
--
-- Not destructive: one new function. Safe to re-apply: CREATE OR REPLACE.
-- ============================================================

BEGIN;

CREATE OR REPLACE FUNCTION studio_course_words_mark_checked(p_course_id UUID, p_word_ids UUID[])
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me     UUID := auth.uid();
  v_marked INTEGER;
BEGIN
  IF v_me IS NULL OR NOT _studio_can_write(v_me)
     OR p_course_id IS NULL OR NOT can_edit_course(p_course_id, v_me) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;
  IF p_word_ids IS NULL OR cardinality(p_word_ids) = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'empty');
  END IF;
  IF cardinality(p_word_ids) > 100 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'too_many_rows');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('course_words:' || p_course_id::text, 0));

  UPDATE course_words
  SET edited_at = now(), updated_at = now()
  WHERE course_id = p_course_id
    AND id = ANY (p_word_ids)
    AND deleted_at IS NULL
    AND edited_at IS NULL
    AND translation IS NOT NULL;
  GET DIAGNOSTICS v_marked = ROW_COUNT;

  RETURN jsonb_build_object('ok', true, 'marked', v_marked);
END;
$$;
REVOKE ALL ON FUNCTION studio_course_words_mark_checked(UUID, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION studio_course_words_mark_checked(UUID, UUID[]) TO authenticated;

COMMIT;
