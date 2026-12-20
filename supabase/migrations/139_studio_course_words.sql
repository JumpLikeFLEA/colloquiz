-- ============================================================
-- 139_studio_course_words.sql — AUTH-031 (#423, docs/decisions/0331 input 5, 0332 section 1,
-- docs/decisions/0337)
--
-- The partner checks and edits a course's word list in Studio. The list may hold thousands of
-- words, so it is paged and searched here, on the server, 50 rows at a time, and never sent
-- whole. Every function checks the course's editor (can_edit_course); every write also checks
-- _studio_can_write (0155), so a lapsed seat can still read the list but not change it.
--
-- Owner's plan review (2026-12-20, AUTH-031):
--   1A  A word may have no translation yet (translation NULL). The course-file import
--       (replace_course_words) still requires one; Studio may leave it empty. _vocab_lookup skips
--       a word with no translation, so the learner falls through to the cache / AI call.
--   2A  A word deleted in Studio is kept as a tombstone (deleted_at), so a course-file re-import
--       does not bring it back. A Studio import or a manual add of the same phrase does.
--   +1  Filters: all, "missing translation" (translation IS NULL), "not checked yet"
--       (edited_at IS NULL).
--   +3  A Studio import overwrites a word edited in Studio, and sets edited_at only on the rows
--       whose translation or note actually changed (or that it adds or restores), so re-importing
--       an unchanged file does not mark every word as checked.
--   Q3  A Studio import writes the accepted rows and skips the refused ones (listed in the
--       preview with their reason); at most 10,000 rows per file.
--
-- Print rule (scripts/board/backlog.mjs, M3 section header), at write time and again before
-- commit:
--   latest migration before this one        -> 138_vocab_translation.sql
--   latest body of the account-delete RPC   -> 136_vocabulary.sql (not re-emitted: course_words
--                                              holds no user data; it goes with its course)
-- Re-emitted bodies, each from its latest definition:
--   _vocab_lookup            137 (skips a word with no translation, and a deleted word)
--   replace_course_words     137 (a deleted word is skipped and counted as skipped_deleted;
--                                 missing_from_file and total count live words only)
-- REQUIRES 137 (course_words, _course_words_parse, replace_course_words, _vocab_lookup),
-- 136 (vocab_phrase_error, _vocab_phrase_key, vocab_translations), 112 (_notebook_trim),
-- 083 (_studio_can_write), 029 (can_edit_course).
--
-- Not destructive: DROP NOT NULL on course_words.translation (every existing row stays valid),
-- ADD COLUMN IF NOT EXISTS deleted_at (nullable, no default), new functions, two re-emitted
-- functions with the same signatures and callers. Safe to re-apply.
-- ============================================================

BEGIN;

-- ── 1. The table: an empty translation, a tombstone ─────────────────────
ALTER TABLE course_words ALTER COLUMN translation DROP NOT NULL;
ALTER TABLE course_words ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;


-- ── 2. Lookup: a live word with a translation (re-emitted from 137) ─────
CREATE OR REPLACE FUNCTION _vocab_lookup(p_phrase_key TEXT, p_course UUID, p_lesson UUID, p_sentence_hash TEXT)
RETURNS TABLE (translation TEXT, source TEXT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT x.translation, x.source
  FROM (
    SELECT cw.translation, 'author'::text AS source, 1 AS rank
    FROM course_words cw
    WHERE p_course IS NOT NULL AND cw.course_id = p_course AND cw.phrase_key = p_phrase_key
      AND cw.translation IS NOT NULL AND cw.deleted_at IS NULL
    UNION ALL
    SELECT t.translation, 'ai'::text, 2
    FROM vocab_translations t
    WHERE t.phrase_key = p_phrase_key AND t.lesson_id = p_lesson AND t.sentence_hash = p_sentence_hash
  ) x
  ORDER BY x.rank
  LIMIT 1
$$;
REVOKE ALL ON FUNCTION _vocab_lookup(TEXT, UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;


-- ── 3. The course-file import (re-emitted from 137) ─────────────────────
-- Unchanged except: a word deleted in Studio is never written (it has edited_at set, so the 137
-- WHERE already skipped it) and is now counted apart as skipped_deleted; missing_from_file,
-- removed and total count live words only.
CREATE OR REPLACE FUNCTION replace_course_words(
  p_course_id UUID,
  p_words     JSONB,
  p_prune     BOOLEAN DEFAULT false,
  p_dry_run   BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_bad      RECORD;
  v_added    INTEGER;
  v_updated  INTEGER;
  v_same     INTEGER;
  v_edited   INTEGER;
  v_deleted  INTEGER;
  v_missing  INTEGER;
  v_prunable INTEGER;
  v_removed  INTEGER := 0;
  v_total    INTEGER;
BEGIN
  IF p_course_id IS NULL OR NOT EXISTS (SELECT 1 FROM courses WHERE id = p_course_id) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'course_not_found');
  END IF;
  IF p_words IS NULL OR jsonb_typeof(p_words) <> 'array' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_an_array');
  END IF;

  -- Two writes to one course's list never interleave their counts and writes.
  PERFORM pg_advisory_xact_lock(hashtextextended('course_words:' || p_course_id::text, 0));

  SELECT w.pos, w.err INTO v_bad
  FROM (
    SELECT r.pos,
           CASE
             WHEN NOT r.shape_ok THEN 'invalid_shape'
             WHEN vocab_phrase_error(r.phrase) IS NOT NULL THEN vocab_phrase_error(r.phrase)
             WHEN r.translation = '' THEN 'translation_empty'
             WHEN char_length(r.translation) > 100 THEN 'translation_too_long'
             WHEN char_length(r.note) > 500 THEN 'note_too_long'
             WHEN count(*) OVER (PARTITION BY r.phrase_key ORDER BY r.pos) > 1 THEN 'duplicate'
           END AS err
    FROM _course_words_parse(p_words) r
  ) w
  WHERE w.err IS NOT NULL
  ORDER BY w.pos
  LIMIT 1;
  IF FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', v_bad.err, 'position', v_bad.pos);
  END IF;

  SELECT
    count(*) FILTER (WHERE c.id IS NULL),
    count(*) FILTER (WHERE c.id IS NOT NULL AND c.edited_at IS NULL
                       AND (c.phrase, c.translation, c.note) IS DISTINCT FROM (r.phrase, r.translation, r.note)),
    count(*) FILTER (WHERE c.id IS NOT NULL AND c.edited_at IS NULL
                       AND (c.phrase, c.translation, c.note) IS NOT DISTINCT FROM (r.phrase, r.translation, r.note)),
    count(*) FILTER (WHERE c.id IS NOT NULL AND c.edited_at IS NOT NULL AND c.deleted_at IS NULL),
    count(*) FILTER (WHERE c.id IS NOT NULL AND c.deleted_at IS NOT NULL)
  INTO v_added, v_updated, v_same, v_edited, v_deleted
  FROM _course_words_parse(p_words) r
  LEFT JOIN course_words c ON c.course_id = p_course_id AND c.phrase_key = r.phrase_key;

  SELECT count(*), count(*) FILTER (WHERE c.edited_at IS NULL)
  INTO v_missing, v_prunable
  FROM course_words c
  WHERE c.course_id = p_course_id
    AND c.deleted_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM _course_words_parse(p_words) r WHERE r.phrase_key = c.phrase_key);

  IF NOT p_dry_run THEN
    INSERT INTO course_words AS c (course_id, phrase, translation, note)
    SELECT p_course_id, r.phrase, r.translation, r.note
    FROM _course_words_parse(p_words) r
    ON CONFLICT ON CONSTRAINT course_words_one_per_phrase DO UPDATE
      SET phrase = EXCLUDED.phrase, translation = EXCLUDED.translation, note = EXCLUDED.note,
          updated_at = now()
      WHERE c.edited_at IS NULL
        AND (c.phrase, c.translation, c.note) IS DISTINCT FROM (EXCLUDED.phrase, EXCLUDED.translation, EXCLUDED.note);

    IF p_prune THEN
      DELETE FROM course_words c
      WHERE c.course_id = p_course_id
        AND c.edited_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM _course_words_parse(p_words) r WHERE r.phrase_key = c.phrase_key);
      GET DIAGNOSTICS v_removed = ROW_COUNT;
    END IF;
  END IF;

  SELECT count(*) INTO v_total FROM course_words WHERE course_id = p_course_id AND deleted_at IS NULL;

  RETURN jsonb_build_object(
    'ok', true, 'dry_run', p_dry_run, 'prune', p_prune,
    'added', v_added, 'updated', v_updated, 'unchanged', v_same, 'skipped_edited', v_edited,
    'skipped_deleted', v_deleted,
    'missing_from_file', v_missing,
    -- What --prune removes (or, in a dry run, would): missing words never edited in Studio.
    'removed', CASE WHEN p_dry_run THEN CASE WHEN p_prune THEN v_prunable ELSE 0 END ELSE v_removed END,
    'total', v_total
  );
END;
$$;
REVOKE ALL ON FUNCTION replace_course_words(UUID, JSONB, BOOLEAN, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION replace_course_words(UUID, JSONB, BOOLEAN, BOOLEAN) TO service_role;


-- ── 4. One word as Studio returns it ────────────────────────────────────
CREATE OR REPLACE FUNCTION _studio_course_word_json(c course_words)
RETURNS JSONB
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'id', c.id, 'phrase', c.phrase, 'translation', c.translation, 'note', c.note,
    'checked', c.edited_at IS NOT NULL, 'updated_at', c.updated_at
  )
$$;
REVOKE ALL ON FUNCTION _studio_course_word_json(course_words) FROM PUBLIC, anon, authenticated;


-- ── 5. The read: one page of 50 ─────────────────────────────────────────
-- p_filter: 'all' | 'missing' (no translation) | 'unchecked' (never written in Studio).
-- p_query matches a substring of the phrase or the translation, case-insensitively; position()
-- rather than LIKE, so a typed % or _ is literal. Sorted by phrase_key, then id. A page past the
-- end is clamped to the last page. Reading needs the editor only, not an active seat (0155).
CREATE OR REPLACE FUNCTION studio_course_words_page(
  p_course_id UUID,
  p_query     TEXT    DEFAULT NULL,
  p_filter    TEXT    DEFAULT 'all',
  p_page      INTEGER DEFAULT 1
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me     UUID := auth.uid();
  v_q      TEXT := NULLIF(lower(btrim(COALESCE(p_query, ''))), '');
  v_size   CONSTANT INTEGER := 50;
  v_all    INTEGER;
  v_miss   INTEGER;
  v_unchk  INTEGER;
  v_match  INTEGER;
  v_pages  INTEGER;
  v_page   INTEGER;
  v_rows   JSONB;
BEGIN
  IF v_me IS NULL OR p_course_id IS NULL OR NOT can_edit_course(p_course_id, v_me) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;
  IF p_filter IS NULL OR p_filter NOT IN ('all', 'missing', 'unchecked') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_filter');
  END IF;
  IF v_q IS NOT NULL AND char_length(v_q) > 100 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'query_too_long');
  END IF;

  -- The three tab counts (before the search) and the match count (after it), in one scan.
  SELECT count(*),
         count(*) FILTER (WHERE c.translation IS NULL),
         count(*) FILTER (WHERE c.edited_at IS NULL),
         count(*) FILTER (WHERE
           (p_filter = 'all' OR (p_filter = 'missing' AND c.translation IS NULL)
                             OR (p_filter = 'unchecked' AND c.edited_at IS NULL))
           AND (v_q IS NULL OR position(v_q IN lower(c.phrase)) > 0
                            OR position(v_q IN lower(COALESCE(c.translation, ''))) > 0))
  INTO v_all, v_miss, v_unchk, v_match
  FROM course_words c
  WHERE c.course_id = p_course_id AND c.deleted_at IS NULL;

  v_pages := GREATEST(1, ceil(v_match::numeric / v_size)::int);
  v_page  := LEAST(GREATEST(COALESCE(p_page, 1), 1), v_pages);

  SELECT COALESCE(jsonb_agg(_studio_course_word_json(s.w) ORDER BY (s.w).phrase_key, (s.w).id), '[]'::jsonb)
  INTO v_rows
  FROM (
    SELECT c AS w
    FROM course_words c
    WHERE c.course_id = p_course_id AND c.deleted_at IS NULL
      AND (p_filter = 'all' OR (p_filter = 'missing' AND c.translation IS NULL)
                            OR (p_filter = 'unchecked' AND c.edited_at IS NULL))
      AND (v_q IS NULL OR position(v_q IN lower(c.phrase)) > 0
                       OR position(v_q IN lower(COALESCE(c.translation, ''))) > 0)
    ORDER BY c.phrase_key, c.id
    LIMIT v_size OFFSET (v_page - 1) * v_size
  ) s;

  RETURN jsonb_build_object(
    'ok', true, 'rows', v_rows, 'page', v_page, 'pages', v_pages, 'page_size', v_size,
    'matching', v_match,
    'counts', jsonb_build_object('all', v_all, 'missing', v_miss, 'unchecked', v_unchk),
    'can_write', _studio_can_write(v_me)
  );
END;
$$;
REVOKE ALL ON FUNCTION studio_course_words_page(UUID, TEXT, TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION studio_course_words_page(UUID, TEXT, TEXT, INTEGER) TO authenticated;


-- ── 6. Checks shared by the writes ──────────────────────────────────────
-- The error for a translation or note as Studio sends it (NULL or '' = empty), or NULL.
CREATE OR REPLACE FUNCTION _studio_course_word_value_error(p_translation TEXT, p_note TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN char_length(_notebook_trim(COALESCE(p_translation, ''))) > 100 THEN 'translation_too_long'
    WHEN char_length(_notebook_trim(COALESCE(p_note, ''))) > 500 THEN 'note_too_long'
  END
$$;
REVOKE ALL ON FUNCTION _studio_course_word_value_error(TEXT, TEXT) FROM PUBLIC, anon, authenticated;


-- ── 7. Add one word ─────────────────────────────────────────────────────
-- A phrase already in the list is refused ('duplicate'); a phrase deleted in Studio comes back
-- with the values typed here (owner, plan review +2).
CREATE OR REPLACE FUNCTION studio_course_word_add(
  p_course_id   UUID,
  p_phrase      TEXT,
  p_translation TEXT DEFAULT NULL,
  p_note        TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me     UUID := auth.uid();
  v_phrase TEXT := _notebook_trim(COALESCE(p_phrase, ''));
  v_tr     TEXT := NULLIF(_notebook_trim(COALESCE(p_translation, '')), '');
  v_note   TEXT := NULLIF(_notebook_trim(COALESCE(p_note, '')), '');
  v_err    TEXT;
  v_old    course_words;
  v_row    course_words;
BEGIN
  IF v_me IS NULL OR NOT _studio_can_write(v_me)
     OR p_course_id IS NULL OR NOT can_edit_course(p_course_id, v_me) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;
  v_err := COALESCE(vocab_phrase_error(v_phrase), _studio_course_word_value_error(v_tr, v_note));
  IF v_err IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', v_err);
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('course_words:' || p_course_id::text, 0));

  SELECT * INTO v_old FROM course_words
  WHERE course_id = p_course_id AND phrase_key = _vocab_phrase_key(v_phrase);
  IF FOUND AND v_old.deleted_at IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'duplicate');
  END IF;

  IF FOUND THEN
    UPDATE course_words
    SET phrase = v_phrase, translation = v_tr, note = v_note, deleted_at = NULL,
        edited_at = now(), updated_at = now()
    WHERE id = v_old.id
    RETURNING * INTO v_row;
  ELSE
    INSERT INTO course_words (course_id, phrase, translation, note, edited_at)
    VALUES (p_course_id, v_phrase, v_tr, v_note, now())
    RETURNING * INTO v_row;
  END IF;

  RETURN jsonb_build_object('ok', true, 'restored', v_old.id IS NOT NULL, 'word', _studio_course_word_json(v_row));
END;
$$;
REVOKE ALL ON FUNCTION studio_course_word_add(UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION studio_course_word_add(UUID, TEXT, TEXT, TEXT) TO authenticated;


-- ── 8. Edit one word's translation and note ─────────────────────────────
-- Both are replaced ('' or NULL = empty). The phrase is fixed: changing it would change its key.
-- Saving, even unchanged, marks the word checked: that is how the partner checks a word.
CREATE OR REPLACE FUNCTION studio_course_word_update(
  p_course_id   UUID,
  p_word_id     UUID,
  p_translation TEXT,
  p_note        TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me   UUID := auth.uid();
  v_tr   TEXT := NULLIF(_notebook_trim(COALESCE(p_translation, '')), '');
  v_note TEXT := NULLIF(_notebook_trim(COALESCE(p_note, '')), '');
  v_err  TEXT;
  v_row  course_words;
BEGIN
  IF v_me IS NULL OR NOT _studio_can_write(v_me)
     OR p_course_id IS NULL OR NOT can_edit_course(p_course_id, v_me) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;
  v_err := _studio_course_word_value_error(v_tr, v_note);
  IF v_err IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', v_err);
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('course_words:' || p_course_id::text, 0));

  UPDATE course_words
  SET translation = v_tr, note = v_note, edited_at = now(), updated_at = now()
  WHERE id = p_word_id AND course_id = p_course_id AND deleted_at IS NULL
  RETURNING * INTO v_row;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_found');
  END IF;

  RETURN jsonb_build_object('ok', true, 'word', _studio_course_word_json(v_row));
END;
$$;
REVOKE ALL ON FUNCTION studio_course_word_update(UUID, UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION studio_course_word_update(UUID, UUID, TEXT, TEXT) TO authenticated;


-- ── 9. Delete one word (a tombstone, owner plan review 2A) ──────────────
-- edited_at is set too, so 137's merge rule (an edited word is never written) holds for it.
CREATE OR REPLACE FUNCTION studio_course_word_delete(p_course_id UUID, p_word_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me UUID := auth.uid();
BEGIN
  IF v_me IS NULL OR NOT _studio_can_write(v_me)
     OR p_course_id IS NULL OR NOT can_edit_course(p_course_id, v_me) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('course_words:' || p_course_id::text, 0));

  UPDATE course_words
  SET deleted_at = now(), edited_at = now(), updated_at = now()
  WHERE id = p_word_id AND course_id = p_course_id AND deleted_at IS NULL;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_found');
  END IF;

  RETURN jsonb_build_object('ok', true);
END;
$$;
REVOKE ALL ON FUNCTION studio_course_word_delete(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION studio_course_word_delete(UUID, UUID) TO authenticated;


-- ── 10. A Studio file's rows, checked ───────────────────────────────────
-- One row per element in file order. err is NULL for a row the import writes. An element is
-- { phrase: string, translation?: string | null, note?: string | null } and nothing else; an
-- empty translation or note is NULL. A later row with the same phrase_key as an earlier
-- acceptable one is refused as 'duplicate'.
CREATE OR REPLACE FUNCTION _studio_course_words_rows(p_words JSONB)
RETURNS TABLE (pos INTEGER, phrase TEXT, phrase_key TEXT, translation TEXT, note TEXT, err TEXT)
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  WITH parsed AS (
    SELECT
      e.ord::int AS pos,
      CASE WHEN jsonb_typeof(e.v -> 'phrase') = 'string' THEN _notebook_trim(e.v ->> 'phrase') END AS phrase,
      CASE WHEN jsonb_typeof(e.v -> 'translation') = 'string' THEN NULLIF(_notebook_trim(e.v ->> 'translation'), '') END AS translation,
      CASE WHEN jsonb_typeof(e.v -> 'note') = 'string' THEN NULLIF(_notebook_trim(e.v ->> 'note'), '') END AS note,
      CASE WHEN jsonb_typeof(e.v) <> 'object' THEN false
           ELSE COALESCE(jsonb_typeof(e.v -> 'phrase') = 'string'
             AND coalesce(jsonb_typeof(e.v -> 'translation'), 'null') IN ('string', 'null')
             AND coalesce(jsonb_typeof(e.v -> 'note'), 'null') IN ('string', 'null')
             AND NOT EXISTS (SELECT 1 FROM jsonb_object_keys(e.v) k WHERE k NOT IN ('phrase', 'translation', 'note')), false)
      END AS shape_ok
    FROM jsonb_array_elements(p_words) WITH ORDINALITY AS e(v, ord)
  ),
  checked AS (
    SELECT p.pos, p.phrase, _vocab_phrase_key(p.phrase) AS phrase_key, p.translation, p.note,
           CASE
             WHEN NOT p.shape_ok THEN 'invalid_shape'
             WHEN vocab_phrase_error(p.phrase) IS NOT NULL THEN vocab_phrase_error(p.phrase)
             ELSE _studio_course_word_value_error(p.translation, p.note)
           END AS err
    FROM parsed p
  )
  SELECT c.pos, c.phrase, c.phrase_key, c.translation, c.note,
         CASE
           WHEN c.err IS NOT NULL THEN c.err
           WHEN count(*) OVER (PARTITION BY c.phrase_key, c.err IS NULL ORDER BY c.pos) > 1 THEN 'duplicate'
         END
  FROM checked c
$$;
REVOKE ALL ON FUNCTION _studio_course_words_rows(JSONB) FROM PUBLIC, anon, authenticated;


-- ── 11. Import a file in Studio: preview (p_dry_run), then one write ────
-- By phrase_key, never duplicating. For each accepted row:
--   new phrase                -> added (edited_at set: written in Studio)
--   a word deleted in Studio  -> restored (owner, plan review +2)
--   a live word               -> updated when its translation or note changes, else unchanged.
-- An empty translation or note in the file keeps the word's current one, so a file of phrases
-- alone never wipes translations. edited_at is set only on added, restored and updated rows
-- (owner, plan review +3). Refused rows are skipped and listed (first 500) with their reason.
CREATE OR REPLACE FUNCTION studio_course_words_import(
  p_course_id UUID,
  p_words     JSONB,
  p_dry_run   BOOLEAN DEFAULT true
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me       UUID := auth.uid();
  v_added    INTEGER;
  v_restored INTEGER;
  v_updated  INTEGER;
  v_same     INTEGER;
  v_refused  INTEGER;
  v_list     JSONB;
  v_total    INTEGER;
BEGIN
  IF v_me IS NULL OR NOT _studio_can_write(v_me)
     OR p_course_id IS NULL OR NOT can_edit_course(p_course_id, v_me) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;
  IF p_words IS NULL OR jsonb_typeof(p_words) <> 'array' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_an_array');
  END IF;
  IF jsonb_array_length(p_words) = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'empty');
  END IF;
  IF jsonb_array_length(p_words) > 10000 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'too_many_rows');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('course_words:' || p_course_id::text, 0));

  SELECT
    count(*) FILTER (WHERE r.err IS NULL AND c.id IS NULL),
    count(*) FILTER (WHERE r.err IS NULL AND c.deleted_at IS NOT NULL),
    count(*) FILTER (WHERE r.err IS NULL AND c.id IS NOT NULL AND c.deleted_at IS NULL
                       AND (COALESCE(r.translation, c.translation), COALESCE(r.note, c.note))
                           IS DISTINCT FROM (c.translation, c.note)),
    count(*) FILTER (WHERE r.err IS NULL AND c.id IS NOT NULL AND c.deleted_at IS NULL
                       AND (COALESCE(r.translation, c.translation), COALESCE(r.note, c.note))
                           IS NOT DISTINCT FROM (c.translation, c.note)),
    count(*) FILTER (WHERE r.err IS NOT NULL)
  INTO v_added, v_restored, v_updated, v_same, v_refused
  FROM _studio_course_words_rows(p_words) r
  LEFT JOIN course_words c ON c.course_id = p_course_id AND c.phrase_key = r.phrase_key;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('position', x.pos, 'phrase', x.phrase, 'error', x.err) ORDER BY x.pos), '[]'::jsonb)
  INTO v_list
  FROM (SELECT * FROM _studio_course_words_rows(p_words) r WHERE r.err IS NOT NULL ORDER BY r.pos LIMIT 500) x;

  IF NOT p_dry_run THEN
    INSERT INTO course_words AS c (course_id, phrase, translation, note, edited_at)
    SELECT p_course_id, r.phrase, r.translation, r.note, now()
    FROM _studio_course_words_rows(p_words) r
    WHERE r.err IS NULL
    ON CONFLICT ON CONSTRAINT course_words_one_per_phrase DO UPDATE
      SET translation = COALESCE(EXCLUDED.translation, c.translation),
          note        = COALESCE(EXCLUDED.note, c.note),
          deleted_at  = NULL,
          edited_at   = now(),
          updated_at  = now()
      WHERE c.deleted_at IS NOT NULL
         OR (COALESCE(EXCLUDED.translation, c.translation), COALESCE(EXCLUDED.note, c.note))
            IS DISTINCT FROM (c.translation, c.note);
  END IF;

  SELECT count(*) INTO v_total FROM course_words WHERE course_id = p_course_id AND deleted_at IS NULL;

  RETURN jsonb_build_object(
    'ok', true, 'dry_run', p_dry_run,
    'added', v_added, 'restored', v_restored, 'updated', v_updated, 'unchanged', v_same,
    'refused', v_refused, 'refused_rows', v_list, 'total', v_total
  );
END;
$$;
REVOKE ALL ON FUNCTION studio_course_words_import(UUID, JSONB, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION studio_course_words_import(UUID, JSONB, BOOLEAN) TO authenticated;

COMMIT;
