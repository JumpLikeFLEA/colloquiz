-- ============================================================
-- 137_course_words.sql — CNT-022 (#422, docs/decisions/0331 input 5, 0332 section 1)
--
-- A course's word list: the author's English phrases with one Russian translation each, written
-- from the course file by scripts/import-lesson.ts (and later by AUTH-031's Studio RPCs). Learners
-- never read the list (0331 input 8): it reaches them only as the translation a new Vocabulary
-- word starts with, through _vocab_lookup, which this migration re-emits with the course's own
-- list first (0331 C; owner, 2026-12-18, CNT-022 plan review A).
--
-- A re-import MERGES (owner, 2026-12-18, CNT-022 plan review B; 0332 section 1): new phrase_keys
-- are added, an existing word is updated only while edited_at is NULL (never written in Studio),
-- a word edited in Studio is skipped, a word missing from the file is kept. Deletion only with
-- p_prune, and even then a word edited in Studio is kept. p_dry_run returns the same counts and
-- writes nothing. The function keeps the name replace_course_words that the card's acceptance
-- uses; what it does is the merge above.
--
-- Print rule (scripts/board/backlog.mjs, M3 section header), at write time and again before
-- commit:
--   latest migration before this one        -> 136_vocabulary.sql
--   latest body of the account-delete RPC   -> 136_vocabulary.sql (not re-emitted: course_words
--                                              holds no user data; it goes with its course)
-- Re-emitted bodies, each from its latest definition:
--   _vocab_lookup            136 (the course's list added before the cache)
-- REQUIRES 136 (vocab_phrase_error, _vocab_phrase_key, vocab_translations, _vocab_lookup),
-- 112 (_notebook_trim), courses.
--
-- Not destructive: creates only, plus the re-emitted _vocab_lookup (same signature, same
-- callers). Safe to re-apply: IF NOT EXISTS / CREATE OR REPLACE.
-- ============================================================

BEGIN;

-- ── 1. The table ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS course_words (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id   UUID        NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  -- The word rule (0332 section 3), the same function vocab_words uses.
  phrase      TEXT        NOT NULL CHECK (vocab_phrase_error(phrase) IS NULL),
  -- vocab_words.phrase_key's expression, verbatim, so a learner's word finds the list entry.
  phrase_key  TEXT        GENERATED ALWAYS AS (
    lower(btrim(translate(phrase, U&'\2018\2019\02BC', U&'\0027\0027\0027'),
                U&' \0009\000A\000B\000C\000D\00A0'))
  ) STORED,
  translation TEXT        NOT NULL CHECK (char_length(translation) BETWEEN 1 AND 100),
  note        TEXT        CHECK (note IS NULL OR char_length(note) BETWEEN 1 AND 500),
  -- NULL until a Studio write (AUTH-031) sets it; a re-import never touches an edited word.
  edited_at   TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT course_words_one_per_phrase UNIQUE (course_id, phrase_key)
);

-- No grant and no policy: only SECURITY DEFINER functions and the service role reach it.
ALTER TABLE course_words ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE course_words FROM PUBLIC, anon, authenticated;


-- ── 2. Parsing a file's list ────────────────────────────────────────────
-- One row per element, in file order (position 1-based), trimmed as lib/courseWords/words.ts
-- trims. shape_ok is false for anything but { phrase: string, translation: string,
-- note?: string | null } with no other key.
CREATE OR REPLACE FUNCTION _course_words_parse(p_words JSONB)
RETURNS TABLE (pos INTEGER, phrase TEXT, phrase_key TEXT, translation TEXT, note TEXT, shape_ok BOOLEAN)
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT
    e.ord::int,
    p.phrase,
    _vocab_phrase_key(p.phrase),
    CASE WHEN jsonb_typeof(e.v -> 'translation') = 'string' THEN _notebook_trim(e.v ->> 'translation') END,
    CASE WHEN jsonb_typeof(e.v -> 'note') = 'string' THEN NULLIF(_notebook_trim(e.v ->> 'note'), '') END,
    CASE WHEN jsonb_typeof(e.v) <> 'object' THEN false
         -- A missing key makes jsonb_typeof NULL; COALESCE keeps shape_ok a boolean.
         ELSE COALESCE(jsonb_typeof(e.v -> 'phrase') = 'string'
          AND jsonb_typeof(e.v -> 'translation') = 'string'
          AND coalesce(jsonb_typeof(e.v -> 'note'), 'null') IN ('string', 'null')
          AND NOT EXISTS (SELECT 1 FROM jsonb_object_keys(e.v) k WHERE k NOT IN ('phrase', 'translation', 'note')), false)
    END
  FROM jsonb_array_elements(p_words) WITH ORDINALITY AS e(v, ord)
  CROSS JOIN LATERAL (
    SELECT CASE WHEN jsonb_typeof(e.v -> 'phrase') = 'string' THEN _notebook_trim(e.v ->> 'phrase') END AS phrase
  ) p
$$;
REVOKE ALL ON FUNCTION _course_words_parse(JSONB) FROM PUBLIC, anon, authenticated;


-- ── 3. The import's write ───────────────────────────────────────────────
-- Answers { ok: true, dry_run, added, updated, unchanged, skipped_edited, missing_from_file,
-- removed, total } or { ok: false, error, position? }. The whole list is checked before anything
-- is written: one bad word refuses the call. Errors: course_not_found, not_an_array,
-- invalid_shape, empty / too_long / too_many_words (the word rule), translation_empty,
-- translation_too_long, note_too_long, duplicate (a phrase_key already earlier in the list).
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

  -- Two imports of one course never interleave their counts and writes.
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
    count(*) FILTER (WHERE c.id IS NOT NULL AND c.edited_at IS NOT NULL)
  INTO v_added, v_updated, v_same, v_edited
  FROM _course_words_parse(p_words) r
  LEFT JOIN course_words c ON c.course_id = p_course_id AND c.phrase_key = r.phrase_key;

  SELECT count(*), count(*) FILTER (WHERE c.edited_at IS NULL)
  INTO v_missing, v_prunable
  FROM course_words c
  WHERE c.course_id = p_course_id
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

  SELECT count(*) INTO v_total FROM course_words WHERE course_id = p_course_id;

  RETURN jsonb_build_object(
    'ok', true, 'dry_run', p_dry_run, 'prune', p_prune,
    'added', v_added, 'updated', v_updated, 'unchanged', v_same, 'skipped_edited', v_edited,
    'missing_from_file', v_missing,
    -- What --prune removes (or, in a dry run, would): missing words never edited in Studio.
    'removed', CASE WHEN p_dry_run THEN CASE WHEN p_prune THEN v_prunable ELSE 0 END ELSE v_removed END,
    'total', v_total
  );
END;
$$;
REVOKE ALL ON FUNCTION replace_course_words(UUID, JSONB, BOOLEAN, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION replace_course_words(UUID, JSONB, BOOLEAN, BOOLEAN) TO service_role;


-- ── 4. Lookup: the course's own list first (re-emitted from 136) ────────
-- A translation for a new word, or no row. The course's own list (source 'author') for every
-- origin, then the shared cache only when a sentence hash is given (a lesson_text word, 0332
-- section 4.4). p_course is the word's course, which the callers derive from a lesson the
-- learner can read (vocab_add) or from the learner's own notebook entry (vocab_add_from_fix,
-- _vocab_import_own_notes): another course's list is never read (0331 C).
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
    UNION ALL
    SELECT t.translation, 'ai'::text, 2
    FROM vocab_translations t
    WHERE t.phrase_key = p_phrase_key AND t.lesson_id = p_lesson AND t.sentence_hash = p_sentence_hash
  ) x
  ORDER BY x.rank
  LIMIT 1
$$;
REVOKE ALL ON FUNCTION _vocab_lookup(TEXT, UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;

COMMIT;
