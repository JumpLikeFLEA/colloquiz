-- ============================================================
-- 143_vocab_meaning_example.sql — VOC-013 (#435, docs/decisions/0345 Decision 3, 0346)
--
-- A short English meaning (at most 60 characters) and a second example sentence (at most 120)
-- per Vocabulary word, for the Study card's back (VIS-011). Both are nullable: a word without
-- them shows the translation alone.
--
-- Where they come from, in the order a word gets them:
--   1. On save, a BEFORE INSERT trigger copies them from the course's word list (source
--      'author'), else from the shared cache for that lesson sentence (source 'ai'), field by
--      field: the list wins (0345, the card).
--   2. A word that had no translation gets all three from the one VOC-003 call
--      (vocab_fill_translation, now taking the meaning and the example; instruction v3, 0346).
--   3. The nightly sweep copies list values that arrived later (vocab_extras_from_lists), then
--      calls Claude for words that have a translation and neither field (vocab_pending_extras,
--      vocab_claim kind 'extras', vocab_fill_extras). An 'extras' claim counts against the same
--      daily cap as 'translation' (vocab_ai_daily_limit, 0332 section 5).
--   A learner never writes them (no new write path from a user session); 'learner' is in the
--   source CHECK for later. A changed phrase clears an 'ai' or 'author' meaning and example
--   (they were for the old phrase) and resets extra_attempts, as 138 does for the translation.
--
-- The stored-value rules, which lib/vocabulary/extras.ts mirrors (the "extras cases" block in
-- supabase/verify/143_vocab_meaning_example.sql is asserted on both sides):
--   meaning  1..vocab_meaning_max() characters after whitespace is run to one space and trimmed,
--            no line break
--   example  1..vocab_example_max() characters, the same, and from the call it must also contain
--            the phrase at word boundaries and not be the saved sentence (vocab_example_error)
--   A value that fails is dropped (stored NULL), never truncated. The course list's values get
--   the limits only: an author may inflect the phrase in her own example (0346).
--
-- Print rule (scripts/board/backlog.mjs, M3 section header), at write time and again before
-- commit:
--   latest migration before this one        -> 142_notebook_own_notes_closed.sql
--   latest body of the account-delete RPC   -> 136_vocabulary.sql (not re-emitted: no new table
--                                              holds a user id; vocab_words and vocab_ai_claims
--                                              are already deleted there)
-- Re-emitted bodies, each from its latest definition:
--   _vocab_word_json             136 (adds meaning, example and their sources)
--   vocab_reset_attempts         138 (also resets extra_attempts and clears ai/author extras)
--   vocab_claim                  138 (adds kind 'extras'; translation and extras share one cap)
--   vocab_fill_translation       138 (two new trailing parameters, DEFAULT NULL; the old
--                                     five-argument signature is dropped, named calls still bind)
--   replace_course_words         139 (meaning and example)
--   _course_words_parse          137 (dropped and re-created: its result gains two columns)
--   _studio_course_word_json     139 (meaning and example)
--   studio_course_word_add       139 (dropped and re-created with meaning, example DEFAULT NULL)
--   studio_course_word_update    139 (dropped and re-created with meaning, example DEFAULT NULL:
--                                     NULL keeps the stored value, '' clears it, so a caller that
--                                     does not send them changes nothing)
--   _studio_course_words_rows    139 (dropped and re-created: its result gains two columns)
--   studio_course_words_import   139 (meaning and example; an empty one keeps the stored value)
-- REQUIRES 136 (vocab_words, vocab_ai_claims, vocab_translations, _vocab_phrase_key, _vocab_fold,
-- _vocab_space, _vocab_sentence_hash, vocab_ai_daily_limit), 137 (course_words), 138
-- (translation_attempts, vocab_ai_claims.word_id, vocab_reset_attempts and its trigger), 139
-- (course_words.deleted_at, _studio_course_word_value_error), 112 (_notebook_trim), 083
-- (_studio_can_write), 029 (can_edit_course).
--
-- Not destructive: ADD COLUMN IF NOT EXISTS (nullable, or one with a constant default), a
-- widened CHECK whose old values all stay valid, new functions and a trigger, re-emitted
-- functions. The DROP FUNCTIONs are of this migration's own re-created functions. No row is
-- updated or deleted. Safe to re-apply: IF NOT EXISTS / CREATE OR REPLACE / DROP ... IF EXISTS.
-- ============================================================

BEGIN;

-- ── 1. The limits ───────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION vocab_meaning_max()
RETURNS INTEGER LANGUAGE sql IMMUTABLE AS $$ SELECT 60 $$;
REVOKE ALL ON FUNCTION vocab_meaning_max() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION vocab_example_max()
RETURNS INTEGER LANGUAGE sql IMMUTABLE AS $$ SELECT 120 $$;
REVOKE ALL ON FUNCTION vocab_example_max() FROM PUBLIC, anon, authenticated;


-- ── 2. Columns ──────────────────────────────────────────────────────────
-- The CHECKs carry the numbers literally (as 136 does for the translation); the verify script
-- asserts they agree with the two functions above.
ALTER TABLE vocab_words ADD COLUMN IF NOT EXISTS meaning TEXT
  CHECK (meaning IS NULL OR char_length(meaning) BETWEEN 1 AND 60);
ALTER TABLE vocab_words ADD COLUMN IF NOT EXISTS meaning_source TEXT
  CHECK (meaning_source IN ('author', 'ai', 'learner'));
ALTER TABLE vocab_words ADD COLUMN IF NOT EXISTS example TEXT
  CHECK (example IS NULL OR char_length(example) BETWEEN 1 AND 120);
ALTER TABLE vocab_words ADD COLUMN IF NOT EXISTS example_source TEXT
  CHECK (example_source IN ('author', 'ai', 'learner'));
-- Failed extras calls, so the sweep stops after 3; set to 3 once the model has answered.
ALTER TABLE vocab_words ADD COLUMN IF NOT EXISTS extra_attempts SMALLINT NOT NULL DEFAULT 0
  CHECK (extra_attempts BETWEEN 0 AND 3);

ALTER TABLE vocab_words DROP CONSTRAINT IF EXISTS vocab_words_meaning_source;
ALTER TABLE vocab_words ADD CONSTRAINT vocab_words_meaning_source CHECK ((meaning IS NULL) = (meaning_source IS NULL));
ALTER TABLE vocab_words DROP CONSTRAINT IF EXISTS vocab_words_example_source;
ALTER TABLE vocab_words ADD CONSTRAINT vocab_words_example_source CHECK ((example IS NULL) = (example_source IS NULL));

ALTER TABLE vocab_translations ADD COLUMN IF NOT EXISTS meaning TEXT
  CHECK (meaning IS NULL OR char_length(meaning) BETWEEN 1 AND 60);
ALTER TABLE vocab_translations ADD COLUMN IF NOT EXISTS example TEXT
  CHECK (example IS NULL OR char_length(example) BETWEEN 1 AND 120);

ALTER TABLE course_words ADD COLUMN IF NOT EXISTS meaning TEXT
  CHECK (meaning IS NULL OR char_length(meaning) BETWEEN 1 AND 60);
ALTER TABLE course_words ADD COLUMN IF NOT EXISTS example TEXT
  CHECK (example IS NULL OR char_length(example) BETWEEN 1 AND 120);

-- The claim kinds: 'extras' is the meaning-and-example call for a word that has a translation.
ALTER TABLE vocab_ai_claims DROP CONSTRAINT IF EXISTS vocab_ai_claims_kind_check;
ALTER TABLE vocab_ai_claims ADD CONSTRAINT vocab_ai_claims_kind_check
  CHECK (kind IN ('translation', 'speech', 'extras'));

-- The sweep reads words with a translation and neither field, oldest first.
CREATE INDEX IF NOT EXISTS vocab_words_extras_pending_idx ON vocab_words (created_at)
  WHERE translation IS NOT NULL AND meaning IS NULL AND example IS NULL;


-- ── 3. The value rules ──────────────────────────────────────────────────
-- A text as stored: NULL for NULL, empty or a line break; otherwise whitespace run to one space
-- and trimmed. lib/vocabulary/extras.ts extrasText is the mirror.
CREATE OR REPLACE FUNCTION _vocab_extra_text(p TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE WHEN p IS NULL OR p ~ '[\r\n]' THEN NULL ELSE NULLIF(_vocab_space(p), '') END
$$;
REVOKE ALL ON FUNCTION _vocab_extra_text(TEXT) FROM PUBLIC, anon, authenticated;

-- The meaning's error, or NULL: 'empty' (nothing usable) or 'too_long'.
CREATE OR REPLACE FUNCTION vocab_meaning_error(p TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN _vocab_extra_text(p) IS NULL THEN 'empty'
    WHEN char_length(_vocab_extra_text(p)) > vocab_meaning_max() THEN 'too_long'
  END
$$;
REVOKE ALL ON FUNCTION vocab_meaning_error(TEXT) FROM PUBLIC, anon, authenticated;

-- A call's example's error, or NULL: 'empty', 'too_long', 'phrase_missing' (the phrase_key is not
-- in it at word boundaries, case and apostrophes folded, a letter, digit or apostrophe on either
-- side breaking the match), 'same_sentence' (it is the saved sentence).
CREATE OR REPLACE FUNCTION vocab_example_error(p TEXT, p_phrase_key TEXT, p_context TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN e.t IS NULL THEN 'empty'
    WHEN char_length(e.t) > vocab_example_max() THEN 'too_long'
    WHEN p_phrase_key IS NULL OR p_phrase_key = ''
      OR _vocab_fold(e.t) !~ ('(^|[^[:alnum:]''])'
           || regexp_replace(p_phrase_key, '([.*+?^${}()|\[\]\\])', '\\\1', 'g')
           || '($|[^[:alnum:]''])') THEN 'phrase_missing'
    WHEN p_context IS NOT NULL AND _vocab_fold(e.t) = _vocab_fold(_vocab_space(p_context)) THEN 'same_sentence'
  END
  FROM (SELECT _vocab_extra_text(p) AS t) e
$$;
REVOKE ALL ON FUNCTION vocab_example_error(TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;


-- ── 4. The word's JSON (re-emitted from 136) ────────────────────────────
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
    'created_at', w.created_at,
    'meaning', w.meaning, 'meaning_source', w.meaning_source,
    'example', w.example, 'example_source', w.example_source)
$$;
REVOKE ALL ON FUNCTION _vocab_word_json(vocab_words) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION _vocab_word_json(vocab_words) TO authenticated;


-- ── 5. On save: the list's values, else the cache's ─────────────────────
-- Field by field, only into a field the insert left empty. The list row must be live; the cache
-- row is the one _vocab_lookup reads (phrase, lesson, sentence), for a lesson_text word only.
CREATE OR REPLACE FUNCTION vocab_fill_extras_on_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_key TEXT := _vocab_phrase_key(NEW.phrase);
  cw    RECORD;
  t     RECORD;
BEGIN
  IF NEW.meaning IS NOT NULL AND NEW.example IS NOT NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.course_id IS NOT NULL THEN
    SELECT c.meaning, c.example INTO cw FROM course_words c
    WHERE c.course_id = NEW.course_id AND c.phrase_key = v_key AND c.deleted_at IS NULL;
    IF FOUND THEN
      IF NEW.meaning IS NULL AND cw.meaning IS NOT NULL THEN
        NEW.meaning := cw.meaning; NEW.meaning_source := 'author';
      END IF;
      IF NEW.example IS NULL AND cw.example IS NOT NULL THEN
        NEW.example := cw.example; NEW.example_source := 'author';
      END IF;
    END IF;
  END IF;
  IF NEW.origin = 'lesson_text' AND NEW.lesson_id IS NOT NULL AND NEW.context IS NOT NULL
     AND (NEW.meaning IS NULL OR NEW.example IS NULL) THEN
    SELECT x.meaning, x.example INTO t FROM vocab_translations x
    WHERE x.phrase_key = v_key AND x.lesson_id = NEW.lesson_id
      AND x.sentence_hash = _vocab_sentence_hash(NEW.context)
    LIMIT 1;
    IF FOUND THEN
      IF NEW.meaning IS NULL AND t.meaning IS NOT NULL THEN
        NEW.meaning := t.meaning; NEW.meaning_source := 'ai';
      END IF;
      IF NEW.example IS NULL AND t.example IS NOT NULL THEN
        NEW.example := t.example; NEW.example_source := 'ai';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION vocab_fill_extras_on_insert() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS vocab_fill_extras_on_insert ON vocab_words;
CREATE TRIGGER vocab_fill_extras_on_insert
  BEFORE INSERT ON vocab_words
  FOR EACH ROW EXECUTE FUNCTION vocab_fill_extras_on_insert();


-- ── 6. A changed phrase (re-emitted from 138) ───────────────────────────
-- 138: its failed translation attempts no longer count. 143: neither do its extras attempts,
-- and an 'ai' or 'author' meaning and example (they were for the old phrase) are cleared; a
-- learner's own would stay.
CREATE OR REPLACE FUNCTION vocab_reset_attempts()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF _vocab_phrase_key(NEW.phrase) IS DISTINCT FROM _vocab_phrase_key(OLD.phrase) THEN
    NEW.translation_attempts := 0;
    NEW.extra_attempts := 0;
    IF NEW.meaning_source IN ('ai', 'author') THEN
      NEW.meaning := NULL; NEW.meaning_source := NULL;
    END IF;
    IF NEW.example_source IN ('ai', 'author') THEN
      NEW.example := NULL; NEW.example_source := NULL;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION vocab_reset_attempts() FROM PUBLIC, anon, authenticated;


-- ── 7. The cap (re-emitted from 138) ────────────────────────────────────
-- 138's answers, in its order, plus kind 'extras':
--   not_needed   for extras: outside the rule, no translation yet, either field already there,
--                3 failed extras calls, or an imported own note (0332 section 4.2)
--   ok           for extras the answer also carries translation and translation_source, so the
--                server sends a list or model translation with the call and never a learner's
--                own (0346 Decision 1)
-- 'translation' and 'extras' claims count together against vocab_ai_daily_limit() and take one
-- advisory lock, so the 50 a day is one figure for both (the card: "counts against the daily
-- cap from VOC-001").
CREATE OR REPLACE FUNCTION vocab_claim(p_word UUID, p_kind TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  w        vocab_words%ROWTYPE;
  v_limit  INTEGER := vocab_ai_daily_limit();
  v_kinds  TEXT[];
  v_n      INTEGER;
  v_oldest TIMESTAMPTZ;
  v_claim  BIGINT;
BEGIN
  IF p_kind IS NULL OR p_kind NOT IN ('translation', 'speech', 'extras') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'bad_kind');
  END IF;
  v_kinds := CASE WHEN p_kind = 'speech' THEN ARRAY['speech'] ELSE ARRAY['translation', 'extras'] END;

  SELECT * INTO w FROM vocab_words WHERE id = p_word FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_found');
  END IF;
  IF NOT w.fits_rule
     OR (p_kind = 'translation' AND w.translation IS NOT NULL)
     OR (p_kind = 'speech' AND w.audio_key IS NOT NULL)
     OR (p_kind = 'extras' AND (w.translation IS NULL OR w.meaning IS NOT NULL OR w.example IS NOT NULL
                                OR w.extra_attempts >= 3 OR w.origin = 'import')) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_needed');
  END IF;
  IF EXISTS (SELECT 1 FROM vocab_ai_claims
             WHERE word_id = w.id AND kind = p_kind AND claimed_at > now() - interval '2 minutes') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'in_flight');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('vocab_claim'),
    hashtext(w.user_id::text || ':' || CASE WHEN p_kind = 'speech' THEN 'speech' ELSE 'translation' END));
  SELECT count(*), min(claimed_at) INTO v_n, v_oldest
  FROM (SELECT claimed_at FROM vocab_ai_claims
        WHERE user_id = w.user_id AND kind = ANY (v_kinds) AND claimed_at > now() - interval '24 hours'
        ORDER BY claimed_at DESC LIMIT v_limit) recent;
  IF v_n >= v_limit THEN
    RETURN jsonb_build_object('ok', false, 'error', 'daily_cap', 'retry_at', v_oldest + interval '24 hours');
  END IF;

  INSERT INTO vocab_ai_claims (user_id, kind, word_id) VALUES (w.user_id, p_kind, w.id)
  RETURNING id INTO v_claim;
  RETURN jsonb_build_object('ok', true, 'claim_id', v_claim, 'phrase', w.phrase,
    'phrase_key', w.phrase_key, 'context', w.context, 'origin', w.origin)
    || CASE WHEN p_kind = 'extras'
         THEN jsonb_build_object('translation', w.translation, 'translation_source', w.translation_source)
         ELSE '{}'::jsonb END;
END;
$$;
REVOKE ALL ON FUNCTION vocab_claim(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vocab_claim(UUID, TEXT) TO service_role;


-- ── 8. The translation call's fill (re-emitted from 138) ────────────────
-- 138's rules unchanged for the translation. 143: p_meaning and p_example, each dropped (NULL)
-- when it fails its rule, go into a field the word does not have yet (source 'ai'), and into a
-- new cache row with the translation. A five-argument named call (the code before VOC-013)
-- binds here with both NULL.
DROP FUNCTION IF EXISTS vocab_fill_translation(UUID, BIGINT, TEXT, TEXT, TEXT);
CREATE OR REPLACE FUNCTION vocab_fill_translation(
  p_word UUID, p_claim BIGINT, p_phrase_key TEXT, p_translation TEXT, p_model TEXT,
  p_meaning TEXT DEFAULT NULL, p_example TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  w        vocab_words%ROWTYPE;
  v_tr     TEXT := NULLIF(_notebook_trim(p_translation), '');
  v_m      TEXT;
  v_e      TEXT;
  v_filled BOOLEAN := false;
  v_cached BOOLEAN := false;
  v_n      INTEGER;
BEGIN
  IF char_length(v_tr) > 100 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'translation_too_long');
  END IF;

  SELECT * INTO w FROM vocab_words WHERE id = p_word FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', true, 'filled', false, 'cached', false, 'released', false);
  END IF;

  IF p_model IS NULL THEN
    DELETE FROM vocab_ai_claims WHERE id = p_claim AND word_id = w.id AND kind = 'translation';
    GET DIAGNOSTICS v_n = ROW_COUNT;
    UPDATE vocab_words SET translation_attempts = LEAST(translation_attempts + 1, 3) WHERE id = w.id;
    RETURN jsonb_build_object('ok', true, 'filled', false, 'cached', false, 'released', v_n > 0);
  END IF;

  IF w.phrase_key IS DISTINCT FROM p_phrase_key THEN
    RETURN jsonb_build_object('ok', true, 'filled', false, 'cached', false, 'released', false);
  END IF;

  IF v_tr IS NULL THEN
    UPDATE vocab_words SET translation_attempts = 3 WHERE id = w.id;
    RETURN jsonb_build_object('ok', true, 'filled', false, 'cached', false, 'released', false);
  END IF;

  v_m := CASE WHEN vocab_meaning_error(p_meaning) IS NULL THEN _vocab_extra_text(p_meaning) END;
  v_e := CASE WHEN vocab_example_error(p_example, w.phrase_key, w.context) IS NULL THEN _vocab_extra_text(p_example) END;

  IF w.origin = 'lesson_text' AND w.lesson_id IS NOT NULL AND w.context IS NOT NULL THEN
    INSERT INTO vocab_translations (phrase_key, lesson_id, sentence_hash, translation, model, meaning, example)
    VALUES (w.phrase_key, w.lesson_id, _vocab_sentence_hash(w.context), v_tr, p_model, v_m, v_e)
    ON CONFLICT DO NOTHING;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_cached := v_n > 0;
  END IF;

  IF w.translation IS NULL THEN
    UPDATE vocab_words
       SET translation = v_tr, translation_source = 'ai',
           meaning        = CASE WHEN meaning IS NULL AND v_m IS NOT NULL THEN v_m ELSE meaning END,
           meaning_source = CASE WHEN meaning IS NULL AND v_m IS NOT NULL THEN 'ai' ELSE meaning_source END,
           example        = CASE WHEN example IS NULL AND v_e IS NOT NULL THEN v_e ELSE example END,
           example_source = CASE WHEN example IS NULL AND v_e IS NOT NULL THEN 'ai' ELSE example_source END,
           updated_at = now()
     WHERE id = w.id;
    v_filled := true;
  END IF;
  RETURN jsonb_build_object('ok', true, 'filled', v_filled, 'cached', v_cached, 'released', false);
END;
$$;
REVOKE ALL ON FUNCTION vocab_fill_translation(UUID, BIGINT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vocab_fill_translation(UUID, BIGINT, TEXT, TEXT, TEXT, TEXT, TEXT) TO service_role;


-- ── 9. The extras call's fill ───────────────────────────────────────────
-- After an 'extras' claim's call. p_model NULL: the call never answered, so the claim is given
-- back and extra_attempts goes up by one (at most 3). Otherwise the model answered: each value
-- that passes its rule goes into a field the word still lacks (source 'ai'), never over a value
-- already there (a list's or a learner's), and extra_attempts is set to 3 so the word is not
-- sent again. The cache row the word's translation came from gets them too, only when that row
-- still holds the word's translation and lacks them. Re-running changes nothing for a word
-- already filled.
CREATE OR REPLACE FUNCTION vocab_fill_extras(
  p_word UUID, p_claim BIGINT, p_phrase_key TEXT, p_meaning TEXT, p_example TEXT, p_model TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  w        vocab_words%ROWTYPE;
  v_m      TEXT;
  v_e      TEXT;
  v_n      INTEGER;
  v_meaning BOOLEAN := false;
  v_example BOOLEAN := false;
BEGIN
  SELECT * INTO w FROM vocab_words WHERE id = p_word FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', true, 'meaning', false, 'example', false, 'released', false);
  END IF;

  IF p_model IS NULL THEN
    DELETE FROM vocab_ai_claims WHERE id = p_claim AND word_id = w.id AND kind = 'extras';
    GET DIAGNOSTICS v_n = ROW_COUNT;
    UPDATE vocab_words SET extra_attempts = LEAST(extra_attempts + 1, 3) WHERE id = w.id;
    RETURN jsonb_build_object('ok', true, 'meaning', false, 'example', false, 'released', v_n > 0);
  END IF;

  IF w.phrase_key IS DISTINCT FROM p_phrase_key THEN
    RETURN jsonb_build_object('ok', true, 'meaning', false, 'example', false, 'released', false);
  END IF;

  v_m := CASE WHEN vocab_meaning_error(p_meaning) IS NULL THEN _vocab_extra_text(p_meaning) END;
  v_e := CASE WHEN vocab_example_error(p_example, w.phrase_key, w.context) IS NULL THEN _vocab_extra_text(p_example) END;
  v_meaning := w.meaning IS NULL AND v_m IS NOT NULL;
  v_example := w.example IS NULL AND v_e IS NOT NULL;

  UPDATE vocab_words
     SET meaning        = CASE WHEN v_meaning THEN v_m ELSE meaning END,
         meaning_source = CASE WHEN v_meaning THEN 'ai' ELSE meaning_source END,
         example        = CASE WHEN v_example THEN v_e ELSE example END,
         example_source = CASE WHEN v_example THEN 'ai' ELSE example_source END,
         extra_attempts = 3,
         updated_at     = CASE WHEN v_meaning OR v_example THEN now() ELSE updated_at END
   WHERE id = w.id;

  IF w.origin = 'lesson_text' AND w.translation_source = 'ai' AND w.lesson_id IS NOT NULL AND w.context IS NOT NULL THEN
    UPDATE vocab_translations t
       SET meaning = COALESCE(t.meaning, v_m), example = COALESCE(t.example, v_e)
     WHERE t.phrase_key = w.phrase_key AND t.lesson_id = w.lesson_id
       AND t.sentence_hash = _vocab_sentence_hash(w.context) AND t.translation = w.translation
       AND (t.meaning IS NULL OR t.example IS NULL);
  END IF;

  RETURN jsonb_build_object('ok', true, 'meaning', v_meaning, 'example', v_example, 'released', false);
END;
$$;
REVOKE ALL ON FUNCTION vocab_fill_extras(UUID, BIGINT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vocab_fill_extras(UUID, BIGINT, TEXT, TEXT, TEXT, TEXT) TO service_role;


-- ── 10. The sweep's two lists ───────────────────────────────────────────
-- List values that arrived after a word was saved, copied without a call: into an empty field or
-- over an 'ai' one (the list wins), never over a learner's. At most p_limit words a run, oldest
-- first. Answers how many words changed. Re-running changes nothing once copied.
CREATE OR REPLACE FUNCTION vocab_extras_from_lists(p_limit INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_n INTEGER;
BEGIN
  WITH todo AS (
    SELECT w.id, c.meaning AS cm, c.example AS ce
    FROM vocab_words w
    JOIN course_words c ON c.course_id = w.course_id AND c.phrase_key = w.phrase_key AND c.deleted_at IS NULL
    WHERE (c.meaning IS NOT NULL AND (w.meaning IS NULL OR w.meaning_source = 'ai') AND w.meaning IS DISTINCT FROM c.meaning)
       OR (c.example IS NOT NULL AND (w.example IS NULL OR w.example_source = 'ai') AND w.example IS DISTINCT FROM c.example)
    ORDER BY w.created_at, w.id
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 1), 1), 2000)
  )
  UPDATE vocab_words w
     SET meaning        = CASE WHEN t.cm IS NOT NULL AND (w.meaning IS NULL OR w.meaning_source = 'ai') THEN t.cm ELSE w.meaning END,
         meaning_source = CASE WHEN t.cm IS NOT NULL AND (w.meaning IS NULL OR w.meaning_source = 'ai') THEN 'author' ELSE w.meaning_source END,
         example        = CASE WHEN t.ce IS NOT NULL AND (w.example IS NULL OR w.example_source = 'ai') THEN t.ce ELSE w.example END,
         example_source = CASE WHEN t.ce IS NOT NULL AND (w.example IS NULL OR w.example_source = 'ai') THEN 'author' ELSE w.example_source END,
         updated_at     = now()
    FROM todo t
   WHERE w.id = t.id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$$;
REVOKE ALL ON FUNCTION vocab_extras_from_lists(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vocab_extras_from_lists(INTEGER) TO service_role;

-- Words the sweep sends for extras, oldest first: in the rule, with a translation, neither field,
-- fewer than 3 failed extras calls, never an imported own note, no Cyrillic in the phrase (0335),
-- and no live list entry carrying either value (vocab_extras_from_lists copies those instead).
CREATE OR REPLACE FUNCTION vocab_pending_extras(p_limit INTEGER)
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT w.id FROM vocab_words w
  WHERE w.translation IS NOT NULL
    AND w.meaning IS NULL AND w.example IS NULL
    AND w.fits_rule
    AND w.origin <> 'import'
    AND w.extra_attempts < 3
    -- U+0400 to U+04FF (Cyrillic), written as the characters themselves.
    AND w.phrase !~ '[Ѐ-ӿ]'
    AND NOT EXISTS (SELECT 1 FROM course_words c
                    WHERE c.course_id = w.course_id AND c.phrase_key = w.phrase_key AND c.deleted_at IS NULL
                      AND (c.meaning IS NOT NULL OR c.example IS NOT NULL))
  ORDER BY w.created_at, w.id
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 1), 1), 500)
$$;
REVOKE ALL ON FUNCTION vocab_pending_extras(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vocab_pending_extras(INTEGER) TO service_role;


-- ── 11. The course-file list (re-emitted from 137 and 139) ──────────────
-- An element is { phrase, translation, note?, meaning?, example? } (each optional one a string or
-- null) and nothing else. meaning and example are trimmed, '' is NULL.
DROP FUNCTION IF EXISTS _course_words_parse(JSONB);
CREATE OR REPLACE FUNCTION _course_words_parse(p_words JSONB)
RETURNS TABLE (pos INTEGER, phrase TEXT, phrase_key TEXT, translation TEXT, note TEXT,
               meaning TEXT, example TEXT, shape_ok BOOLEAN)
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
    CASE WHEN jsonb_typeof(e.v -> 'meaning') = 'string' THEN NULLIF(_notebook_trim(e.v ->> 'meaning'), '') END,
    CASE WHEN jsonb_typeof(e.v -> 'example') = 'string' THEN NULLIF(_notebook_trim(e.v ->> 'example'), '') END,
    CASE WHEN jsonb_typeof(e.v) <> 'object' THEN false
         -- A missing key makes jsonb_typeof NULL; COALESCE keeps shape_ok a boolean.
         ELSE COALESCE(jsonb_typeof(e.v -> 'phrase') = 'string'
          AND jsonb_typeof(e.v -> 'translation') = 'string'
          AND coalesce(jsonb_typeof(e.v -> 'note'), 'null') IN ('string', 'null')
          AND coalesce(jsonb_typeof(e.v -> 'meaning'), 'null') IN ('string', 'null')
          AND coalesce(jsonb_typeof(e.v -> 'example'), 'null') IN ('string', 'null')
          AND NOT EXISTS (SELECT 1 FROM jsonb_object_keys(e.v) k
                          WHERE k NOT IN ('phrase', 'translation', 'note', 'meaning', 'example')), false)
    END
  FROM jsonb_array_elements(p_words) WITH ORDINALITY AS e(v, ord)
  CROSS JOIN LATERAL (
    SELECT CASE WHEN jsonb_typeof(e.v -> 'phrase') = 'string' THEN _notebook_trim(e.v ->> 'phrase') END AS phrase
  ) p
$$;
REVOKE ALL ON FUNCTION _course_words_parse(JSONB) FROM PUBLIC, anon, authenticated;

-- 139's rules, with meaning and example compared and written like the note, and two new errors
-- after note_too_long: meaning_too_long, example_too_long.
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
             WHEN char_length(r.meaning) > vocab_meaning_max() THEN 'meaning_too_long'
             WHEN char_length(r.example) > vocab_example_max() THEN 'example_too_long'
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
                       AND (c.phrase, c.translation, c.note, c.meaning, c.example)
                           IS DISTINCT FROM (r.phrase, r.translation, r.note, r.meaning, r.example)),
    count(*) FILTER (WHERE c.id IS NOT NULL AND c.edited_at IS NULL
                       AND (c.phrase, c.translation, c.note, c.meaning, c.example)
                           IS NOT DISTINCT FROM (r.phrase, r.translation, r.note, r.meaning, r.example)),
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
    INSERT INTO course_words AS c (course_id, phrase, translation, note, meaning, example)
    SELECT p_course_id, r.phrase, r.translation, r.note, r.meaning, r.example
    FROM _course_words_parse(p_words) r
    ON CONFLICT ON CONSTRAINT course_words_one_per_phrase DO UPDATE
      SET phrase = EXCLUDED.phrase, translation = EXCLUDED.translation, note = EXCLUDED.note,
          meaning = EXCLUDED.meaning, example = EXCLUDED.example,
          updated_at = now()
      WHERE c.edited_at IS NULL
        AND (c.phrase, c.translation, c.note, c.meaning, c.example)
            IS DISTINCT FROM (EXCLUDED.phrase, EXCLUDED.translation, EXCLUDED.note, EXCLUDED.meaning, EXCLUDED.example);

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


-- ── 12. Studio (re-emitted from 139) ────────────────────────────────────
CREATE OR REPLACE FUNCTION _studio_course_word_json(c course_words)
RETURNS JSONB
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'id', c.id, 'phrase', c.phrase, 'translation', c.translation, 'note', c.note,
    'meaning', c.meaning, 'example', c.example,
    'checked', c.edited_at IS NOT NULL, 'updated_at', c.updated_at
  )
$$;
REVOKE ALL ON FUNCTION _studio_course_word_json(course_words) FROM PUBLIC, anon, authenticated;

-- The error for a meaning or example as Studio sends it (NULL or '' = empty), or NULL.
CREATE OR REPLACE FUNCTION _studio_course_word_extras_error(p_meaning TEXT, p_example TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN char_length(_notebook_trim(COALESCE(p_meaning, ''))) > vocab_meaning_max() THEN 'meaning_too_long'
    WHEN char_length(_notebook_trim(COALESCE(p_example, ''))) > vocab_example_max() THEN 'example_too_long'
  END
$$;
REVOKE ALL ON FUNCTION _studio_course_word_extras_error(TEXT, TEXT) FROM PUBLIC, anon, authenticated;

-- 139's add, plus meaning and example (NULL or '' = none).
DROP FUNCTION IF EXISTS studio_course_word_add(UUID, TEXT, TEXT, TEXT);
CREATE OR REPLACE FUNCTION studio_course_word_add(
  p_course_id   UUID,
  p_phrase      TEXT,
  p_translation TEXT DEFAULT NULL,
  p_note        TEXT DEFAULT NULL,
  p_meaning     TEXT DEFAULT NULL,
  p_example     TEXT DEFAULT NULL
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
  v_m      TEXT := NULLIF(_notebook_trim(COALESCE(p_meaning, '')), '');
  v_e      TEXT := NULLIF(_notebook_trim(COALESCE(p_example, '')), '');
  v_err    TEXT;
  v_old    course_words;
  v_row    course_words;
BEGIN
  IF v_me IS NULL OR NOT _studio_can_write(v_me)
     OR p_course_id IS NULL OR NOT can_edit_course(p_course_id, v_me) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;
  v_err := COALESCE(vocab_phrase_error(v_phrase), _studio_course_word_value_error(v_tr, v_note),
                    _studio_course_word_extras_error(v_m, v_e));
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
    SET phrase = v_phrase, translation = v_tr, note = v_note, meaning = v_m, example = v_e,
        deleted_at = NULL, edited_at = now(), updated_at = now()
    WHERE id = v_old.id
    RETURNING * INTO v_row;
  ELSE
    INSERT INTO course_words (course_id, phrase, translation, note, meaning, example, edited_at)
    VALUES (p_course_id, v_phrase, v_tr, v_note, v_m, v_e, now())
    RETURNING * INTO v_row;
  END IF;

  RETURN jsonb_build_object('ok', true, 'restored', v_old.id IS NOT NULL, 'word', _studio_course_word_json(v_row));
END;
$$;
REVOKE ALL ON FUNCTION studio_course_word_add(UUID, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION studio_course_word_add(UUID, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;

-- 139's update: translation and note replaced ('' or NULL = empty), as before. meaning and
-- example: NULL keeps the stored value, '' clears it, so the code before VOC-013, which does not
-- send them, changes nothing. Saving still marks the word checked.
DROP FUNCTION IF EXISTS studio_course_word_update(UUID, UUID, TEXT, TEXT);
CREATE OR REPLACE FUNCTION studio_course_word_update(
  p_course_id   UUID,
  p_word_id     UUID,
  p_translation TEXT,
  p_note        TEXT,
  p_meaning     TEXT DEFAULT NULL,
  p_example     TEXT DEFAULT NULL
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
  v_m    TEXT := NULLIF(_notebook_trim(COALESCE(p_meaning, '')), '');
  v_e    TEXT := NULLIF(_notebook_trim(COALESCE(p_example, '')), '');
  v_err  TEXT;
  v_row  course_words;
BEGIN
  IF v_me IS NULL OR NOT _studio_can_write(v_me)
     OR p_course_id IS NULL OR NOT can_edit_course(p_course_id, v_me) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;
  v_err := COALESCE(_studio_course_word_value_error(v_tr, v_note), _studio_course_word_extras_error(v_m, v_e));
  IF v_err IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', v_err);
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('course_words:' || p_course_id::text, 0));

  UPDATE course_words
  SET translation = v_tr, note = v_note,
      meaning = CASE WHEN p_meaning IS NULL THEN meaning ELSE v_m END,
      example = CASE WHEN p_example IS NULL THEN example ELSE v_e END,
      edited_at = now(), updated_at = now()
  WHERE id = p_word_id AND course_id = p_course_id AND deleted_at IS NULL
  RETURNING * INTO v_row;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_found');
  END IF;

  RETURN jsonb_build_object('ok', true, 'word', _studio_course_word_json(v_row));
END;
$$;
REVOKE ALL ON FUNCTION studio_course_word_update(UUID, UUID, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION studio_course_word_update(UUID, UUID, TEXT, TEXT, TEXT, TEXT) TO authenticated;

-- 139's file rows, plus meaning and example (optional, string or null; '' is NULL).
DROP FUNCTION IF EXISTS _studio_course_words_rows(JSONB);
CREATE OR REPLACE FUNCTION _studio_course_words_rows(p_words JSONB)
RETURNS TABLE (pos INTEGER, phrase TEXT, phrase_key TEXT, translation TEXT, note TEXT,
               meaning TEXT, example TEXT, err TEXT)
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
      CASE WHEN jsonb_typeof(e.v -> 'meaning') = 'string' THEN NULLIF(_notebook_trim(e.v ->> 'meaning'), '') END AS meaning,
      CASE WHEN jsonb_typeof(e.v -> 'example') = 'string' THEN NULLIF(_notebook_trim(e.v ->> 'example'), '') END AS example,
      CASE WHEN jsonb_typeof(e.v) <> 'object' THEN false
           ELSE COALESCE(jsonb_typeof(e.v -> 'phrase') = 'string'
             AND coalesce(jsonb_typeof(e.v -> 'translation'), 'null') IN ('string', 'null')
             AND coalesce(jsonb_typeof(e.v -> 'note'), 'null') IN ('string', 'null')
             AND coalesce(jsonb_typeof(e.v -> 'meaning'), 'null') IN ('string', 'null')
             AND coalesce(jsonb_typeof(e.v -> 'example'), 'null') IN ('string', 'null')
             AND NOT EXISTS (SELECT 1 FROM jsonb_object_keys(e.v) k
                             WHERE k NOT IN ('phrase', 'translation', 'note', 'meaning', 'example')), false)
      END AS shape_ok
    FROM jsonb_array_elements(p_words) WITH ORDINALITY AS e(v, ord)
  ),
  checked AS (
    SELECT p.pos, p.phrase, _vocab_phrase_key(p.phrase) AS phrase_key, p.translation, p.note,
           p.meaning, p.example,
           CASE
             WHEN NOT p.shape_ok THEN 'invalid_shape'
             WHEN vocab_phrase_error(p.phrase) IS NOT NULL THEN vocab_phrase_error(p.phrase)
             ELSE COALESCE(_studio_course_word_value_error(p.translation, p.note),
                           _studio_course_word_extras_error(p.meaning, p.example))
           END AS err
    FROM parsed p
  )
  SELECT c.pos, c.phrase, c.phrase_key, c.translation, c.note, c.meaning, c.example,
         CASE
           WHEN c.err IS NOT NULL THEN c.err
           WHEN count(*) OVER (PARTITION BY c.phrase_key, c.err IS NULL ORDER BY c.pos) > 1 THEN 'duplicate'
         END
  FROM checked c
$$;
REVOKE ALL ON FUNCTION _studio_course_words_rows(JSONB) FROM PUBLIC, anon, authenticated;

-- 139's import; an empty meaning or example in the file keeps the word's current one, like the
-- translation and the note.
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
                       AND (COALESCE(r.translation, c.translation), COALESCE(r.note, c.note),
                            COALESCE(r.meaning, c.meaning), COALESCE(r.example, c.example))
                           IS DISTINCT FROM (c.translation, c.note, c.meaning, c.example)),
    count(*) FILTER (WHERE r.err IS NULL AND c.id IS NOT NULL AND c.deleted_at IS NULL
                       AND (COALESCE(r.translation, c.translation), COALESCE(r.note, c.note),
                            COALESCE(r.meaning, c.meaning), COALESCE(r.example, c.example))
                           IS NOT DISTINCT FROM (c.translation, c.note, c.meaning, c.example)),
    count(*) FILTER (WHERE r.err IS NOT NULL)
  INTO v_added, v_restored, v_updated, v_same, v_refused
  FROM _studio_course_words_rows(p_words) r
  LEFT JOIN course_words c ON c.course_id = p_course_id AND c.phrase_key = r.phrase_key;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('position', x.pos, 'phrase', x.phrase, 'error', x.err) ORDER BY x.pos), '[]'::jsonb)
  INTO v_list
  FROM (SELECT * FROM _studio_course_words_rows(p_words) r WHERE r.err IS NOT NULL ORDER BY r.pos LIMIT 500) x;

  IF NOT p_dry_run THEN
    INSERT INTO course_words AS c (course_id, phrase, translation, note, meaning, example, edited_at)
    SELECT p_course_id, r.phrase, r.translation, r.note, r.meaning, r.example, now()
    FROM _studio_course_words_rows(p_words) r
    WHERE r.err IS NULL
    ON CONFLICT ON CONSTRAINT course_words_one_per_phrase DO UPDATE
      SET translation = COALESCE(EXCLUDED.translation, c.translation),
          note        = COALESCE(EXCLUDED.note, c.note),
          meaning     = COALESCE(EXCLUDED.meaning, c.meaning),
          example     = COALESCE(EXCLUDED.example, c.example),
          deleted_at  = NULL,
          edited_at   = now(),
          updated_at  = now()
      WHERE c.deleted_at IS NOT NULL
         OR (COALESCE(EXCLUDED.translation, c.translation), COALESCE(EXCLUDED.note, c.note),
             COALESCE(EXCLUDED.meaning, c.meaning), COALESCE(EXCLUDED.example, c.example))
            IS DISTINCT FROM (c.translation, c.note, c.meaning, c.example);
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
