-- ============================================================
-- 136_vocabulary.sql — VOC-002 (#419, docs/decisions/0331, 0332)
--
-- The learner's Vocabulary: four tables, the word rule, the learner's RPCs, the paged read, the
-- own-notes import the owner runs later, and erasure. Translation and speech calls are not here:
-- vocab_claim waits for VOC-003, vocab_fill_translation and vocab_fill_audio for VOC-004 (owner,
-- 2026-12-18, VOC-002 plan).
--
-- Print rule (scripts/board/backlog.mjs, M3 section header), at write time and again before
-- commit:
--   latest migration before this one        -> 135_attempt_summary_listens.sql
--   latest body of the account-delete RPC   -> 131_lava_payments.sql
-- Re-emitted bodies, each from its latest definition:
--   delete_my_account        131 (two DELETEs added, section 8)
-- REQUIRES 037 (profiles.deleted_at), 058 (can_read_lesson), 112 (notebook_entries,
-- _notebook_trim), 119 (profiles), 131.
--
-- Shared and private (0332 section 4.4, owner 2026-12-18): a word records where it came from in
-- `origin`, set by the RPC and never by the caller. Only `lesson_text` (a phrase highlighted in a
-- lesson sentence, which it must appear in) reads the shared translation cache, keyed by
-- (phrase_key, lesson_id, sentence_hash); `typed`, `fix` and `import` never read or write it.
-- Every key column of the cache is NOT NULL, so no NULLS NOT DISTINCT is needed.
--
-- Not destructive: creates only, plus the re-emitted delete_my_account. The import (section 7)
-- deletes own notebook rows when it is RUN; this migration never runs it, and on hosted the
-- owner does (0331 ruling 11). Safe to re-apply: IF NOT EXISTS / CREATE OR REPLACE /
-- DROP ... IF EXISTS.
-- ============================================================

BEGIN;

-- ── 1. Helpers ──────────────────────────────────────────────────────────
-- The word rule (0332 section 3): after _notebook_trim, at least 1 and at most 5 words, at most
-- 40 characters. Words are split on _notebook_trim's seven characters; a token made only of the
-- listed punctuation is not a word. lib/vocabulary/phrase.ts mirrors it; the cases both assert are
-- in supabase/verify/136_vocabulary.sql.
CREATE OR REPLACE FUNCTION vocab_phrase_error(p TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN w.n = 0                  THEN 'empty'
    WHEN char_length(w.s) > 40    THEN 'too_long'
    WHEN w.n > 5                  THEN 'too_many_words'
  END
  FROM (
    SELECT x.s,
           (SELECT count(*)
              FROM regexp_split_to_table(x.s, U&'[\0020\0009\000A\000B\000C\000D\00A0]+') AS t(tok)
             WHERE t.tok <> ''
               AND translate(t.tok, '-–—―‒•·▪◦‣*"''«»“”„‘’‚‹›`()[]{}<>.,;:!?…/&+', '') <> '') AS n
    FROM (SELECT _notebook_trim(p) AS s) x
  ) w
$$;
REVOKE ALL ON FUNCTION vocab_phrase_error(TEXT) FROM PUBLIC, anon, authenticated;

-- 112's phrase_key expression, verbatim, for comparing a phrase before it is stored.
CREATE OR REPLACE FUNCTION _vocab_phrase_key(p TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT lower(btrim(translate(p, U&'\2018\2019\02BC', U&'\0027\0027\0027'),
                     U&' \0009\000A\000B\000C\000D\00A0'))
$$;
REVOKE ALL ON FUNCTION _vocab_phrase_key(TEXT) FROM PUBLIC, anon, authenticated;

-- A longer text folded the same way, without the trim, so a phrase_key can be found inside it.
CREATE OR REPLACE FUNCTION _vocab_fold(p TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$ SELECT lower(translate(p, U&'\2018\2019\02BC', U&'\0027\0027\0027')) $$;
REVOKE ALL ON FUNCTION _vocab_fold(TEXT) FROM PUBLIC, anon, authenticated;

-- The lesson sentence as stored: JavaScript's \s, run to one space, both ends trimmed
-- (lib/vocabulary/phrase.ts vocabContext; the cases are in the verify script).
CREATE OR REPLACE FUNCTION _vocab_space(p TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT btrim(regexp_replace(p,
    U&'[\0009\000A\000B\000C\000D\0020\00A0\1680\2000-\200A\2028\2029\202F\205F\3000\FEFF]+', ' ', 'g'), ' ')
$$;
REVOKE ALL ON FUNCTION _vocab_space(TEXT) FROM PUBLIC, anon, authenticated;

-- The cache's sentence key: SHA-256 of the stored (normalised) sentence, hex.
CREATE OR REPLACE FUNCTION _vocab_sentence_hash(p TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$ SELECT encode(sha256(convert_to(_vocab_space(p), 'UTF8')), 'hex') $$;
REVOKE ALL ON FUNCTION _vocab_sentence_hash(TEXT) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION vocab_word_limit()
RETURNS INTEGER LANGUAGE sql IMMUTABLE AS $$ SELECT 1000 $$;
REVOKE ALL ON FUNCTION vocab_word_limit() FROM PUBLIC, anon, authenticated;

-- Per kind, per learner, per rolling 24 hours (0332 section 5). Read by VOC-003's vocab_claim.
CREATE OR REPLACE FUNCTION vocab_ai_daily_limit()
RETURNS INTEGER LANGUAGE sql IMMUTABLE AS $$ SELECT 50 $$;
REVOKE ALL ON FUNCTION vocab_ai_daily_limit() FROM PUBLIC, anon, authenticated;


-- ── 2. Tables ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS vocab_words (
  id                 UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Profiles survive erasure, so delete_my_account deletes explicitly (section 8).
  user_id            UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  phrase             TEXT        NOT NULL,
  phrase_key         TEXT        GENERATED ALWAYS AS (
    lower(btrim(translate(phrase, U&'\2018\2019\02BC', U&'\0027\0027\0027'),
                U&' \0009\000A\000B\000C\000D\00A0'))
  ) STORED,
  -- One stored answer to "is this a word", so the Quiz filter, the mode minimums and the
  -- "not in the Quiz" mark cannot disagree (0332 section 1).
  fits_rule          BOOLEAN     GENERATED ALWAYS AS (vocab_phrase_error(phrase) IS NULL) STORED,
  -- Where the word came from (0332 section 4.4). Only lesson_text uses the shared cache.
  origin             TEXT        NOT NULL CHECK (origin IN ('lesson_text', 'typed', 'fix', 'import')),
  translation        TEXT        CHECK (translation IS NULL OR char_length(translation) BETWEEN 1 AND 100),
  translation_source TEXT        CHECK (translation_source IN ('author', 'ai', 'learner')),
  note               TEXT        CHECK (note IS NULL OR char_length(note) BETWEEN 1 AND 500),
  context            TEXT        CHECK (context IS NULL OR char_length(context) BETWEEN 1 AND 400),
  -- A deleted course or lesson never deletes a learner's word.
  course_id          UUID        REFERENCES courses(id) ON DELETE SET NULL,
  lesson_id          UUID        REFERENCES lessons(id) ON DELETE SET NULL,
  course_title       TEXT,
  lesson_title       TEXT,
  box                SMALLINT    NOT NULL DEFAULT 0 CHECK (box BETWEEN 0 AND 5),
  box_changed_at     TIMESTAMPTZ,
  -- Written only by VOC-004's job.
  audio_key          TEXT,
  -- The notebook_entries.id an imported own note came from; no FK, the notebook row goes.
  source_entry_id    UUID        UNIQUE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT vocab_words_one_per_phrase UNIQUE (user_id, phrase_key),
  CONSTRAINT vocab_words_translation_source CHECK ((translation IS NULL) = (translation_source IS NULL)),
  -- Only an imported own note may break the word rule, and only up to the own-note limit (112).
  CONSTRAINT vocab_words_rule CHECK (fits_rule OR (source_entry_id IS NOT NULL AND char_length(phrase) BETWEEN 1 AND 200)),
  CONSTRAINT vocab_words_import CHECK ((origin = 'import') = (source_entry_id IS NOT NULL)),
  CONSTRAINT vocab_words_lesson_text CHECK (origin <> 'lesson_text' OR context IS NOT NULL)
);
-- Keyset paging, newest first, on (created_at, id) both descending.
CREATE INDEX IF NOT EXISTS vocab_words_page_idx ON vocab_words (user_id, created_at DESC, id DESC);

-- The per-learner cap's counter (0332 section 1). Rows older than 48 hours go in VOC-003's sweep.
CREATE TABLE IF NOT EXISTS vocab_ai_claims (
  id         BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  kind       TEXT        NOT NULL CHECK (kind IN ('translation', 'speech')),
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS vocab_ai_claims_user_idx ON vocab_ai_claims (user_id, kind, claimed_at DESC);

-- The shared translation cache: no user id. Only lesson_text words read it (_vocab_lookup) and
-- only VOC-004's vocab_fill_translation writes it.
CREATE TABLE IF NOT EXISTS vocab_translations (
  phrase_key    TEXT        NOT NULL,
  lesson_id     UUID        NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  sentence_hash TEXT        NOT NULL CHECK (sentence_hash ~ '^[0-9a-f]{64}$'),
  translation   TEXT        NOT NULL CHECK (char_length(translation) BETWEEN 1 AND 100),
  model         TEXT        NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (phrase_key, lesson_id, sentence_hash)
);

-- One clip per phrase and voice (VOC-004 fills it, and settles private clips, 0332 section 4.4).
CREATE TABLE IF NOT EXISTS vocab_audio (
  phrase_key TEXT        NOT NULL,
  voice      TEXT        NOT NULL,
  path       TEXT        NOT NULL,
  bytes      INTEGER     NOT NULL CHECK (bytes > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (phrase_key, voice)
);

ALTER TABLE vocab_words        ENABLE ROW LEVEL SECURITY;
ALTER TABLE vocab_ai_claims    ENABLE ROW LEVEL SECURITY;
ALTER TABLE vocab_translations ENABLE ROW LEVEL SECURITY;
ALTER TABLE vocab_audio        ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE vocab_words, vocab_ai_claims, vocab_translations, vocab_audio
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE vocab_words TO authenticated;

-- The learner only: no teacher or author policy (0331 D, privacy policy 1.19 section 5).
DROP POLICY IF EXISTS "vocab_words: owner read" ON vocab_words;
CREATE POLICY "vocab_words: owner read" ON vocab_words
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));


-- ── 3. The cap: 1,000 words per learner (the 112 shape) ─────────────────
CREATE OR REPLACE FUNCTION vocab_enforce_word_cap()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('vocab_words:' || NEW.user_id::text, 0));
  IF (SELECT count(*) FROM vocab_words WHERE user_id = NEW.user_id) >= vocab_word_limit() THEN
    RAISE EXCEPTION 'vocabulary word limit reached (%)', vocab_word_limit()
      USING ERRCODE = 'PT429', DETAIL = 'word_cap';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION vocab_enforce_word_cap() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS vocab_word_cap ON vocab_words;
CREATE TRIGGER vocab_word_cap
  BEFORE INSERT ON vocab_words
  FOR EACH ROW EXECUTE FUNCTION vocab_enforce_word_cap();


-- ── 4. Lookup and the word's JSON ───────────────────────────────────────
-- A translation for a new word, or no row. VOC-002: the shared cache only, and only when a
-- sentence hash is given (a lesson_text word). CNT-022 re-emits it with the course's own list
-- first (0331 C), for every origin; other courses' lists are never read.
CREATE OR REPLACE FUNCTION _vocab_lookup(p_phrase_key TEXT, p_course UUID, p_lesson UUID, p_sentence_hash TEXT)
RETURNS TABLE (translation TEXT, source TEXT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT t.translation, 'ai'::text
  FROM vocab_translations t
  WHERE t.phrase_key = p_phrase_key AND t.lesson_id = p_lesson AND t.sentence_hash = p_sentence_hash
  LIMIT 1
$$;
REVOKE ALL ON FUNCTION _vocab_lookup(TEXT, UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION _vocab_word_json(w vocab_words)
RETURNS JSONB
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT jsonb_build_object(
    'id', w.id, 'phrase', w.phrase, 'translation', w.translation,
    'translation_source', w.translation_source, 'note', w.note, 'context', w.context,
    'origin', w.origin, 'course_id', w.course_id, 'course_title', w.course_title,
    'lesson_id', w.lesson_id, 'lesson_title', w.lesson_title, 'box', w.box,
    'box_changed_at', w.box_changed_at, 'audio_key', w.audio_key, 'fits_rule', w.fits_rule,
    'created_at', w.created_at)
$$;
REVOKE ALL ON FUNCTION _vocab_word_json(vocab_words) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION _vocab_word_json(vocab_words) TO authenticated;

-- What an add or an edit answers. needs_* tell the server whether to call a provider (VOC-003,
-- VOC-004), after vocab_claim: never in SQL, never before the word is saved. A word outside the
-- rule is never translated or voiced.
CREATE OR REPLACE FUNCTION _vocab_result(w vocab_words, p_existing BOOLEAN)
RETURNS JSONB
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT jsonb_build_object('ok', true, 'existing', p_existing, 'word', _vocab_word_json(w),
    'needs_translation', w.fits_rule AND w.translation IS NULL,
    'needs_audio', w.fits_rule AND w.audio_key IS NULL)
$$;
REVOKE ALL ON FUNCTION _vocab_result(vocab_words, BOOLEAN) FROM PUBLIC, anon, authenticated;

-- The caller, if they may write: signed in, with a profile that is not deleted.
CREATE OR REPLACE FUNCTION _vocab_caller_error()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL THEN 'unauthenticated'
    WHEN NOT EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND deleted_at IS NULL) THEN 'not_allowed'
  END
$$;
REVOKE ALL ON FUNCTION _vocab_caller_error() FROM PUBLIC, anon, authenticated;


-- ── 5. The learner's writes ─────────────────────────────────────────────
-- Every phrase arrives already through lib/vocabulary/phrase.ts vocabPhrase; SQL trims with
-- _notebook_trim and checks the rule, nothing more (0332 section 2).
CREATE OR REPLACE FUNCTION vocab_add(p_phrase TEXT, p_context TEXT, p_course UUID, p_lesson UUID, p_note TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me      UUID := auth.uid();
  v_phrase  TEXT := _notebook_trim(p_phrase);
  v_note    TEXT := NULLIF(_notebook_trim(p_note), '');
  v_context TEXT := NULLIF(_vocab_space(p_context), '');
  v_err     TEXT := _vocab_caller_error();
  v_key     TEXT;
  v_course  UUID;
  v_ctitle  TEXT;
  v_ltitle  TEXT;
  v_origin  TEXT;
  v_tr      TEXT;
  v_src     TEXT;
  w         vocab_words%ROWTYPE;
BEGIN
  IF v_err IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', v_err);
  END IF;
  v_err := vocab_phrase_error(v_phrase);
  IF v_err IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', v_err);
  END IF;
  IF char_length(v_note) > 500 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'note_too_long');
  END IF;
  IF char_length(v_context) > 400 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'context_too_long');
  END IF;

  IF p_lesson IS NOT NULL THEN
    -- Unknown and unreadable read the same (112).
    IF NOT can_read_lesson(p_lesson) THEN
      RETURN jsonb_build_object('ok', false, 'error', 'not_readable');
    END IF;
    SELECT c.id, c.title, l.title INTO v_course, v_ctitle, v_ltitle
    FROM lessons l JOIN courses c ON c.id = l.course_id WHERE l.id = p_lesson;
    IF p_course IS NOT NULL AND p_course IS DISTINCT FROM v_course THEN
      RETURN jsonb_build_object('ok', false, 'error', 'not_readable');
    END IF;
  ELSE
    IF p_course IS NOT NULL THEN
      RETURN jsonb_build_object('ok', false, 'error', 'not_readable');
    END IF;
    v_context := NULL;
  END IF;

  v_key := _vocab_phrase_key(v_phrase);
  -- The owner's minimum (2026-12-18): a sentence is kept only if the phrase is in it. No check
  -- against the lesson document.
  IF v_context IS NOT NULL AND strpos(_vocab_fold(v_context), v_key) = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'phrase_not_in_context');
  END IF;
  v_origin := CASE WHEN v_context IS NOT NULL THEN 'lesson_text' ELSE 'typed' END;

  SELECT * INTO w FROM vocab_words WHERE user_id = v_me AND phrase_key = v_key;
  IF FOUND THEN
    RETURN _vocab_result(w, true);
  END IF;

  SELECT l.translation, l.source INTO v_tr, v_src
  FROM _vocab_lookup(v_key, v_course, p_lesson,
                     CASE WHEN v_origin = 'lesson_text' THEN _vocab_sentence_hash(v_context) END) l;

  INSERT INTO vocab_words (user_id, phrase, origin, translation, translation_source, note, context,
                           course_id, lesson_id, course_title, lesson_title)
  VALUES (v_me, v_phrase, v_origin, v_tr, v_src, v_note, v_context,
          v_course, p_lesson, v_ctitle, v_ltitle)
  ON CONFLICT ON CONSTRAINT vocab_words_one_per_phrase DO NOTHING
  RETURNING * INTO w;
  IF NOT FOUND THEN
    -- A concurrent add of the same phrase won.
    SELECT * INTO w FROM vocab_words WHERE user_id = v_me AND phrase_key = v_key;
    RETURN _vocab_result(w, true);
  END IF;
  RETURN _vocab_result(w, false);
END;
$$;
REVOKE ALL ON FUNCTION vocab_add(TEXT, TEXT, UUID, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION vocab_add(TEXT, TEXT, UUID, UUID, TEXT) TO authenticated;

-- "+" on a fix: the phrase must be in the fix's correction. The learner's own speech, so the word
-- is private (origin 'fix'): the cache is neither read nor written.
CREATE OR REPLACE FUNCTION vocab_add_from_fix(p_entry UUID, p_phrase TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me      UUID := auth.uid();
  v_phrase  TEXT := _notebook_trim(p_phrase);
  v_err     TEXT := _vocab_caller_error();
  v_key     TEXT;
  v_context TEXT;
  v_tr      TEXT;
  v_src     TEXT;
  e         notebook_entries%ROWTYPE;
  w         vocab_words%ROWTYPE;
BEGIN
  IF v_err IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', v_err);
  END IF;
  SELECT * INTO e FROM notebook_entries WHERE id = p_entry AND user_id = v_me AND kind = 'fix';
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_found');
  END IF;
  v_err := vocab_phrase_error(v_phrase);
  IF v_err IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', v_err);
  END IF;
  v_key := _vocab_phrase_key(v_phrase);
  IF strpos(_vocab_fold(e.correction), v_key) = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'phrase_not_in_fix');
  END IF;
  v_context := NULLIF(_vocab_space(e.correction), '');
  IF char_length(v_context) > 400 THEN
    v_context := NULL;
  END IF;

  SELECT * INTO w FROM vocab_words WHERE user_id = v_me AND phrase_key = v_key;
  IF FOUND THEN
    RETURN _vocab_result(w, true);
  END IF;

  SELECT l.translation, l.source INTO v_tr, v_src
  FROM _vocab_lookup(v_key, e.course_id, e.lesson_id, NULL) l;

  INSERT INTO vocab_words (user_id, phrase, origin, translation, translation_source, context,
                           course_id, lesson_id, course_title, lesson_title)
  VALUES (v_me, v_phrase, 'fix', v_tr, v_src, v_context,
          e.course_id, e.lesson_id, e.course_title, e.lesson_title)
  ON CONFLICT ON CONSTRAINT vocab_words_one_per_phrase DO NOTHING
  RETURNING * INTO w;
  IF NOT FOUND THEN
    SELECT * INTO w FROM vocab_words WHERE user_id = v_me AND phrase_key = v_key;
    RETURN _vocab_result(w, true);
  END IF;
  RETURN _vocab_result(w, false);
END;
$$;
REVOKE ALL ON FUNCTION vocab_add_from_fix(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION vocab_add_from_fix(UUID, TEXT) TO authenticated;

-- p_phrase and p_note replace the stored values. p_translation: NULL keeps the stored one; the
-- stored text keeps its source; other text is the learner's; '' clears it (0332 section 2).
-- A changed phrase_key resets the box, clears the clip and an ai or author translation (it was
-- for the old phrase), and a lesson_text word whose new phrase is not in its sentence becomes
-- typed, so an edit cannot steer the shared cache.
CREATE OR REPLACE FUNCTION vocab_edit(p_word UUID, p_phrase TEXT, p_translation TEXT, p_note TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me      UUID := auth.uid();
  v_phrase  TEXT := _notebook_trim(p_phrase);
  v_note    TEXT := NULLIF(_notebook_trim(p_note), '');
  v_err     TEXT := _vocab_caller_error();
  v_key     TEXT;
  v_changed BOOLEAN;
  v_t       TEXT;
  v_tr      TEXT;
  v_src     TEXT;
  v_origin  TEXT;
  w         vocab_words%ROWTYPE;
BEGIN
  IF v_err IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', v_err);
  END IF;
  SELECT * INTO w FROM vocab_words WHERE id = p_word AND user_id = v_me FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_found');
  END IF;
  -- An imported long note may be saved with its phrase unchanged, so its note can be edited.
  IF v_phrase IS DISTINCT FROM w.phrase THEN
    v_err := vocab_phrase_error(v_phrase);
    IF v_err IS NOT NULL THEN
      RETURN jsonb_build_object('ok', false, 'error', v_err);
    END IF;
  END IF;
  IF char_length(v_note) > 500 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'note_too_long');
  END IF;

  v_key := _vocab_phrase_key(v_phrase);
  v_changed := v_key IS DISTINCT FROM w.phrase_key;
  IF v_changed AND EXISTS (SELECT 1 FROM vocab_words
                           WHERE user_id = v_me AND phrase_key = v_key AND id <> w.id) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'duplicate');
  END IF;

  v_tr := w.translation;
  v_src := w.translation_source;
  IF p_translation IS NOT NULL THEN
    v_t := NULLIF(_notebook_trim(p_translation), '');
    IF v_t IS NULL THEN
      v_tr := NULL; v_src := NULL;
    ELSIF v_t IS DISTINCT FROM w.translation THEN
      IF char_length(v_t) > 100 THEN
        RETURN jsonb_build_object('ok', false, 'error', 'translation_too_long');
      END IF;
      v_tr := v_t; v_src := 'learner';
    END IF;
  END IF;
  IF v_changed AND v_src IN ('ai', 'author') THEN
    v_tr := NULL; v_src := NULL;
  END IF;

  v_origin := w.origin;
  IF v_changed AND v_origin = 'lesson_text' AND strpos(_vocab_fold(w.context), v_key) = 0 THEN
    v_origin := 'typed';
  END IF;

  UPDATE vocab_words
     SET phrase             = v_phrase,
         note               = v_note,
         translation        = v_tr,
         translation_source = v_src,
         origin             = v_origin,
         audio_key          = CASE WHEN v_changed THEN NULL ELSE audio_key END,
         box                = CASE WHEN v_changed THEN 0 ELSE box END,
         box_changed_at     = CASE WHEN v_changed AND box <> 0 THEN now() ELSE box_changed_at END,
         updated_at         = now()
   WHERE id = w.id
  RETURNING * INTO w;
  RETURN _vocab_result(w, false);
END;
$$;
REVOKE ALL ON FUNCTION vocab_edit(UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION vocab_edit(UUID, TEXT, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION vocab_delete(p_word UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_err TEXT := _vocab_caller_error();
BEGIN
  IF v_err IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', v_err);
  END IF;
  DELETE FROM vocab_words WHERE id = p_word AND user_id = auth.uid();
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_found');
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;
REVOKE ALL ON FUNCTION vocab_delete(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION vocab_delete(UUID) TO authenticated;

-- Any box 0–5 for the caller's own word (0332 section 6); box_changed_at moves only when the box
-- does.
CREATE OR REPLACE FUNCTION vocab_set_box(p_word UUID, p_box SMALLINT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_err TEXT := _vocab_caller_error();
  v_box SMALLINT;
BEGIN
  IF v_err IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', v_err);
  END IF;
  IF p_box IS NULL OR p_box NOT BETWEEN 0 AND 5 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'bad_box');
  END IF;
  UPDATE vocab_words
     SET box            = p_box,
         box_changed_at = CASE WHEN box <> p_box THEN now() ELSE box_changed_at END,
         updated_at     = CASE WHEN box <> p_box THEN now() ELSE updated_at END
   WHERE id = p_word AND user_id = auth.uid()
  RETURNING box INTO v_box;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_found');
  END IF;
  RETURN jsonb_build_object('ok', true, 'box', v_box);
END;
$$;
REVOKE ALL ON FUNCTION vocab_set_box(UUID, SMALLINT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION vocab_set_box(UUID, SMALLINT) TO authenticated;


-- ── 6. The read, a page at a time (0332 section 2, 0331 ruling 9) ───────
-- Newest first, keyset paged on (created_at, id). p_limit is clamped to 1–1000, so the Quiz reads
-- its whole filter in one call. p_course NULL is every word; an array is those courses. p_quiz
-- keeps words in the rule with a translation. `courses` (the chips, counted under p_quiz but not
-- p_course) comes on the first page only. SECURITY INVOKER: RLS decides the rows.
CREATE OR REPLACE FUNCTION my_vocabulary(
  p_course         UUID[]      DEFAULT NULL,
  p_quiz           BOOLEAN     DEFAULT false,
  p_before_created TIMESTAMPTZ DEFAULT NULL,
  p_before_id      UUID        DEFAULT NULL,
  p_limit          INTEGER     DEFAULT 50)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH lim AS (SELECT greatest(1, least(1000, COALESCE(p_limit, 50))) AS n),
  q AS (
    SELECT w, w.course_id, w.course_title, w.created_at, w.id FROM vocab_words w
    WHERE w.user_id = (SELECT auth.uid())
      AND (NOT COALESCE(p_quiz, false) OR (w.fits_rule AND w.translation IS NOT NULL))
  ),
  f AS (SELECT * FROM q WHERE p_course IS NULL OR q.course_id = ANY (p_course)),
  page AS (
    SELECT f.w, f.created_at, f.id, row_number() OVER (ORDER BY f.created_at DESC, f.id DESC) AS rn
    FROM f
    WHERE p_before_created IS NULL OR p_before_id IS NULL
       OR (f.created_at, f.id) < (p_before_created, p_before_id)
    ORDER BY f.created_at DESC, f.id DESC
    LIMIT (SELECT n FROM lim) + 1
  )
  SELECT jsonb_build_object(
    'words', COALESCE((
      SELECT jsonb_agg(_vocab_word_json(p.w) ORDER BY p.rn)
      FROM page p WHERE p.rn <= (SELECT n FROM lim)), '[]'::jsonb),
    'next', (
      SELECT jsonb_build_object('created_at', p.created_at, 'id', p.id)
      FROM page p
      WHERE p.rn = (SELECT n FROM lim)
        AND EXISTS (SELECT 1 FROM page x WHERE x.rn = (SELECT n FROM lim) + 1)),
    'total', (SELECT count(*) FROM f)
  )
  || CASE WHEN p_before_created IS NULL AND p_before_id IS NULL THEN
       jsonb_build_object('courses', COALESCE((
         SELECT jsonb_agg(jsonb_build_object('course_id', c.course_id, 'title', c.title, 'count', c.n)
                          ORDER BY c.title, c.course_id)
         FROM (SELECT q.course_id, (array_agg(q.course_title ORDER BY q.created_at DESC))[1] AS title,
                      count(*) AS n
               FROM q WHERE q.course_id IS NOT NULL GROUP BY q.course_id) c), '[]'::jsonb))
     ELSE '{}'::jsonb END
$$;
REVOKE ALL ON FUNCTION my_vocabulary(UUID[], BOOLEAN, TIMESTAMPTZ, UUID, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION my_vocabulary(UUID[], BOOLEAN, TIMESTAMPTZ, UUID, INTEGER) TO authenticated;


-- ── 7. Own notes move into Vocabulary (0332 section 4) ──────────────────
-- Service role only; the owner runs it on hosted after the push that ships VOC-005 and VOC-006
-- (0331 ruling 11). Each own row: within the rule or over it, it becomes an 'import' word with
-- its note, no sentence, and a translation only from the course's word list (_vocab_lookup with
-- no sentence hash: nothing until CNT-022). Never sent to a provider by this. A phrase the
-- learner already has merges the note onto a word without one, else is skipped; a word past the
-- cap is skipped. Copied and merged rows are deleted in the same transaction; skipped rows stay.
CREATE OR REPLACE FUNCTION _vocab_import_own_notes()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r        RECORD;
  v_tr     TEXT;
  v_src    TEXT;
  v_word   vocab_words%ROWTYPE;
  v_fits   BOOLEAN;
  v_own_notes INTEGER; v_already INTEGER := 0; v_in_rule INTEGER := 0; v_long INTEGER := 0;
  v_merged INTEGER := 0; v_dup INTEGER := 0; v_cap INTEGER := 0; v_deleted INTEGER := 0;
  v_words_before INTEGER; v_own_before INTEGER;
  v_out    JSONB;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('vocab_import_own_notes', 0));
  SELECT count(*) INTO v_words_before FROM vocab_words;
  SELECT count(*) INTO v_own_before FROM notebook_entries WHERE kind = 'own';
  v_own_notes := v_own_before;

  FOR r IN
    SELECT e.* FROM notebook_entries e WHERE e.kind = 'own'
    ORDER BY e.user_id, e.created_at, e.id
  LOOP
    IF EXISTS (SELECT 1 FROM vocab_words WHERE source_entry_id = r.id) THEN
      v_already := v_already + 1;
      CONTINUE;
    END IF;

    SELECT * INTO v_word FROM vocab_words WHERE user_id = r.user_id AND phrase_key = r.phrase_key FOR UPDATE;
    IF FOUND THEN
      IF v_word.note IS NULL AND r.note IS NOT NULL THEN
        UPDATE vocab_words SET note = r.note, updated_at = now() WHERE id = v_word.id;
        DELETE FROM notebook_entries WHERE id = r.id;
        v_merged := v_merged + 1; v_deleted := v_deleted + 1;
      ELSE
        v_dup := v_dup + 1;
      END IF;
      CONTINUE;
    END IF;

    IF (SELECT count(*) FROM vocab_words WHERE user_id = r.user_id) >= vocab_word_limit() THEN
      v_cap := v_cap + 1;
      CONTINUE;
    END IF;

    v_fits := vocab_phrase_error(r.phrase) IS NULL;
    v_tr := NULL; v_src := NULL;
    IF v_fits THEN
      SELECT l.translation, l.source INTO v_tr, v_src FROM _vocab_lookup(r.phrase_key, r.course_id, r.lesson_id, NULL) l;
    END IF;

    INSERT INTO vocab_words (user_id, phrase, origin, translation, translation_source, note,
                             course_id, lesson_id, course_title, lesson_title, source_entry_id, created_at)
    VALUES (r.user_id, r.phrase, 'import', v_tr, v_src, r.note,
            r.course_id, r.lesson_id, r.course_title, r.lesson_title, r.id, r.created_at)
    ON CONFLICT (source_entry_id) DO NOTHING;
    IF FOUND THEN
      IF v_fits THEN v_in_rule := v_in_rule + 1; ELSE v_long := v_long + 1; END IF;
      DELETE FROM notebook_entries WHERE id = r.id;
      v_deleted := v_deleted + 1;
    ELSE
      v_already := v_already + 1;
    END IF;
  END LOOP;

  v_out := jsonb_build_object(
    'own_notes', v_own_notes, 'already_imported', v_already,
    'imported_in_rule', v_in_rule, 'imported_long', v_long, 'merged_note', v_merged,
    'skipped_duplicate', v_dup, 'skipped_cap', v_cap, 'own_deleted', v_deleted,
    'words_before', v_words_before, 'words_after', (SELECT count(*) FROM vocab_words),
    'own_before', v_own_before, 'own_after', (SELECT count(*) FROM notebook_entries WHERE kind = 'own'));
  RAISE NOTICE 'vocab import: %', v_out;
  RETURN v_out;
END;
$$;
REVOKE ALL ON FUNCTION _vocab_import_own_notes() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION _vocab_import_own_notes() TO service_role;


-- == 8. delete_my_account: from 131, Vocabulary deleted =====================
CREATE OR REPLACE FUNCTION delete_my_account()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me       UUID := auth.uid();
  v_blocking JSONB;
  v_voice    TEXT[];
  v_imp_objs TEXT[];
  v_imp_files TEXT[];
BEGIN
  IF v_me IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'unauthenticated');
  END IF;

  SELECT jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name))
    INTO v_blocking
  FROM groups g
  WHERE g.owner_id = v_me
    AND EXISTS (
      SELECT 1 FROM group_members m
      WHERE m.group_id = g.id AND m.user_id <> v_me
    );

  IF v_blocking IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'owns_groups', 'groups', v_blocking);
  END IF;

  DELETE FROM groups g
  WHERE g.owner_id = v_me
    AND NOT EXISTS (
      SELECT 1 FROM group_members m
      WHERE m.group_id = g.id AND m.user_id <> v_me
    );

  DELETE FROM group_members WHERE user_id = v_me;

  -- Every object under the caller's segment, sent or not.
  SELECT COALESCE(array_agg(o.name ORDER BY o.name), ARRAY[]::TEXT[])
    INTO v_voice
  FROM storage.objects o
  WHERE o.bucket_id = 'voice-recordings'
    AND (storage.foldername(o.name))[2] = v_me::text;
  INSERT INTO voice_object_deletions (object_name, reason)
  SELECT unnest(v_voice), 'account_deleted'
  ON CONFLICT (object_name) DO NOTHING;

  DELETE FROM voice_feedback f
  USING voice_submissions s
  WHERE s.id = f.submission_id AND s.user_id = v_me;
  -- PROG-012 (0235): the notebook, own notes and summaries included. The profile row stays, so
  -- the ON DELETE CASCADE from profiles would never fire.
  DELETE FROM notebook_entries         WHERE user_id = v_me;
  DELETE FROM notebook_summaries       WHERE user_id = v_me;
  -- VOC-002 (0332 section 1; privacy-policy.md section 9): the caller's words and the cap's
  -- counter. The profile row stays, so the ON DELETE CASCADE would never fire.
  DELETE FROM vocab_words              WHERE user_id = v_me;
  DELETE FROM vocab_ai_claims          WHERE user_id = v_me;
  DELETE FROM voice_submissions        WHERE user_id = v_me;
  -- WRITE-002 (0225 Decision 10): written answers and the feedback on them.
  DELETE FROM writing_feedback f
  USING writing_submissions s
  WHERE s.id = f.submission_id AND s.user_id = v_me;
  DELETE FROM writing_submissions      WHERE user_id = v_me;
  -- 129 (0313): the texts the caller checked with AI, with their feedback.
  DELETE FROM writing_checks           WHERE user_id = v_me;
  -- VOICE-011: the send ledger. The profile row stays, so its ON DELETE CASCADE never fires;
  -- analyses went with the takes above.
  DELETE FROM voice_analysis_sends     WHERE user_id = v_me;
  DELETE FROM run_final_comments       WHERE user_id = v_me;
  -- CNT-018 (docs/decisions/0203): the caller's course imports. The profile row stays, so the
  -- ON DELETE CASCADE would never fire. What the rows and the bucket still hold is returned
  -- for the route to remove (the voice_objects pattern); the daily sweep catches what fails.
  SELECT COALESCE(array_agg(o.name ORDER BY o.name), ARRAY[]::TEXT[])
    INTO v_imp_objs
  FROM storage.objects o
  WHERE o.bucket_id = 'course-imports'
    AND (storage.foldername(o.name))[1] = v_me::text;
  SELECT COALESCE(array_agg(c.anthropic_file_id), ARRAY[]::TEXT[])
    INTO v_imp_files
  FROM course_imports c
  WHERE c.user_id = v_me AND c.anthropic_file_id IS NOT NULL;
  DELETE FROM course_imports           WHERE user_id = v_me;

  DELETE FROM notifications            WHERE user_id = v_me;
  DELETE FROM notification_preferences WHERE user_id = v_me;
  DELETE FROM quiz_sessions            WHERE user_id = v_me;
  DELETE FROM lesson_attempts          WHERE user_id = v_me;
  DELETE FROM signup_acquisitions      WHERE user_id = v_me;
  DELETE FROM lesson_opens             WHERE user_id = v_me;
  -- 126 (0310): the clips the caller listened to.
  DELETE FROM lesson_listens           WHERE user_id = v_me;
  DELETE FROM run_invites              WHERE claimed_by = v_me;
  DELETE FROM run_enrolments           WHERE user_id = v_me;
  DELETE FROM course_entitlements      WHERE user_id = v_me;
  -- 131 (0315): the caller's orders stay for the accounts (amount, currency, status, dates)
  -- without the person: the buyer and the receipt email go, and every webhook delivery
  -- tied to those orders loses its payload, which carries the buyer's email.
  UPDATE payment_events
     SET payload = jsonb_build_object('redacted', 'account_deleted')
   WHERE order_id IN (SELECT id FROM payment_orders WHERE user_id = v_me);
  UPDATE payment_orders
     SET user_id = NULL, receipt_email = NULL
   WHERE user_id = v_me;
  -- 125 (0307): the caller's free-access passes, with the admin's note on them.
  DELETE FROM access_passes            WHERE user_id = v_me;
  -- TCH-001 (privacy-policy.md §9: "then deleted outright").
  DELETE FROM teacher_student_links    WHERE student_id = v_me OR teacher_id = v_me;
  DELETE FROM teacher_join_tokens      WHERE teacher_id = v_me;
  -- TCH-002: the caller's own groups (memberships cascade). Memberships of the
  -- caller as a student go with the link deletes above (trigger, section 3).
  DELETE FROM teacher_groups           WHERE teacher_id = v_me;
  -- TCH-004 (0144 Q4; privacy-policy.md §9): every conversation the caller is a
  -- party to, both sides. Messages (and anything a later card hangs off them)
  -- go with the conversation by ON DELETE CASCADE.
  DELETE FROM teacher_conversations    WHERE student_id = v_me OR teacher_id = v_me;
  -- TCH-005 (privacy-policy.md §9: "removed from the teacher's groups and homework"):
  -- the caller's own assignments (targets cascade) and, as a student, their direct
  -- targets. Group-derived homework ended with the 077 membership trigger.
  DELETE FROM homework_assignments     WHERE teacher_id = v_me;
  DELETE FROM homework_targets         WHERE student_id = v_me;
  -- TCH-007 (0154 Decision 8): the caller's seat, with its public name and the
  -- admin's notes. The profile row stays, so the cascade would not remove it.
  DELETE FROM author_seats             WHERE user_id = v_me;
  -- COH-016 (privacy-policy.md section 9: "delete your calendar feed token"). The profile
  -- row stays, so the ON DELETE CASCADE on the token table would never fire.
  DELETE FROM calendar_feed_tokens     WHERE user_id = v_me;
  -- COH-010 (privacy-policy.md section 9: "your Telegram chat id"). The profile row
  -- stays, so the ON DELETE CASCADE on these tables would never fire.
  DELETE FROM telegram_link_tokens     WHERE user_id = v_me;
  DELETE FROM telegram_links           WHERE user_id = v_me;

  UPDATE profiles
     SET full_name           = NULL,
         city                = NULL,
         display_name        = 'Deleted user',
         avatar_url          = NULL,
         leaderboard_opt_out = TRUE,
         deleted_at          = now()
   WHERE id = v_me;

  RETURN jsonb_build_object('ok', true, 'voice_objects', to_jsonb(v_voice),
                            'import_objects', to_jsonb(v_imp_objs), 'import_files', to_jsonb(v_imp_files));
END;
$$;

REVOKE ALL ON FUNCTION delete_my_account() FROM public, anon;
GRANT EXECUTE ON FUNCTION delete_my_account() TO authenticated;

COMMIT;
