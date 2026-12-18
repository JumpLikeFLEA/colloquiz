-- ============================================================
-- 138_vocab_translation.sql — VOC-003 (#424, docs/decisions/0331 ruling 6, 0332 sections 2 and 5,
-- 0335)
--
-- The AI translation of a Vocabulary word, as the server runs it after the course's word list
-- and the cache missed (_vocab_lookup, 137): claim a place under the learner's daily cap, call
-- Claude Haiku 5.5 (0335, owner 2026-12-19), fill the word. All of it is service role only; the
-- learner's session never reaches these functions.
--
--   vocab_claim                  the 50-a-day cap (0332 section 5.2), per word, per kind
--   vocab_fill_translation       writes only while the word has no translation (a learner's own
--                                survives); the shared cache only for a lesson_text word (0332
--                                section 4.4); a call that never answered releases its claim
--   vocab_pending_translations   the retry sweep's list (the 0319 pattern)
--   vocab_purge_claims           claims older than 48 hours (0332 owner's call 5)
--
-- Two columns, both on 136's own new tables (hosted: 0 vocab rows, CNT-022 evidence 2026-12-19):
--   vocab_ai_claims.word_id           which word a claim was for, so a failed call releases that
--                                     word's claim (0332 section 2) and a second caller sees one
--                                     in flight
--   vocab_words.translation_attempts  failed calls, so the sweep stops after 3 instead of paying
--                                     for the same failure every night (0335 Decision 4); reset
--                                     when the phrase changes
-- Neither carries anything new about a person: claims already hold user_id (136), and the
-- request to Claude carries the phrase and its sentence only.
--
-- Print rule (scripts/board/backlog.mjs, M3 section header), at write time and again before
-- commit:
--   latest migration before this one        -> 137_course_words.sql
--   latest body of the account-delete RPC   -> 136_vocabulary.sql (not re-emitted: it already
--                                              deletes vocab_ai_claims and vocab_words, and the
--                                              cache holds no user id)
-- Re-emitted bodies: none.
-- REQUIRES 136 (vocab_words, vocab_ai_claims, vocab_translations, vocab_ai_daily_limit,
-- _vocab_phrase_key, _vocab_sentence_hash), 112 (_notebook_trim), 129 (the feature CHECK's last
-- definition).
--
-- Not destructive: two ADD COLUMN IF NOT EXISTS (one with a constant default) on tables with no
-- rows on hosted, a widened CHECK whose old values all remain valid, new functions, a trigger and
-- an index. Safe to re-apply: IF NOT EXISTS / CREATE OR REPLACE / DROP ... IF EXISTS on its own
-- objects.
-- ============================================================

BEGIN;

-- ── 1. The ledger's feature ─────────────────────────────────────────────
ALTER TABLE provider_usage_events DROP CONSTRAINT IF EXISTS provider_usage_events_feature_check;
ALTER TABLE provider_usage_events ADD CONSTRAINT provider_usage_events_feature_check
  CHECK (feature IN ('voice_analysis', 'course_import', 'writing_analysis', 'vocab_translation'));


-- ── 2. Columns ──────────────────────────────────────────────────────────
ALTER TABLE vocab_ai_claims ADD COLUMN IF NOT EXISTS word_id UUID REFERENCES vocab_words(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS vocab_ai_claims_word_idx ON vocab_ai_claims (word_id, kind, claimed_at DESC);

ALTER TABLE vocab_words ADD COLUMN IF NOT EXISTS translation_attempts SMALLINT NOT NULL DEFAULT 0
  CHECK (translation_attempts BETWEEN 0 AND 3);

-- The sweep reads words still without a translation, oldest first.
CREATE INDEX IF NOT EXISTS vocab_words_pending_idx ON vocab_words (created_at) WHERE translation IS NULL;

-- A changed phrase is a new question: its failed attempts no longer count. Compared on the
-- phrase_key expression (the generated column is not computed yet in a BEFORE trigger).
CREATE OR REPLACE FUNCTION vocab_reset_attempts()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF _vocab_phrase_key(NEW.phrase) IS DISTINCT FROM _vocab_phrase_key(OLD.phrase) THEN
    NEW.translation_attempts := 0;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION vocab_reset_attempts() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS vocab_reset_attempts ON vocab_words;
CREATE TRIGGER vocab_reset_attempts
  BEFORE UPDATE OF phrase ON vocab_words
  FOR EACH ROW EXECUTE FUNCTION vocab_reset_attempts();


-- ── 3. The cap ──────────────────────────────────────────────────────────
-- One place under the word's learner's cap for one provider call. Answers, in this order:
--   not_found        no such word
--   not_needed       outside the word rule, or the translation (clip) is already there
--   in_flight        a claim for this word and kind is under 2 minutes old
--   daily_cap        the learner's newest vocab_ai_daily_limit() claims of this kind are all
--                    in the last 24 hours; retry_at is when the oldest of them leaves the window
--   ok               claimed: claim_id, and what the call needs (phrase, context, origin)
-- The word's row lock serialises two claims of one word; the advisory lock serialises one
-- learner's claims of one kind, so the count and the insert cannot interleave (the 112 shape).
CREATE OR REPLACE FUNCTION vocab_claim(p_word UUID, p_kind TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  w        vocab_words%ROWTYPE;
  v_limit  INTEGER := vocab_ai_daily_limit();
  v_n      INTEGER;
  v_oldest TIMESTAMPTZ;
  v_claim  BIGINT;
BEGIN
  IF p_kind IS NULL OR p_kind NOT IN ('translation', 'speech') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'bad_kind');
  END IF;

  SELECT * INTO w FROM vocab_words WHERE id = p_word FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_found');
  END IF;
  IF NOT w.fits_rule
     OR (p_kind = 'translation' AND w.translation IS NOT NULL)
     OR (p_kind = 'speech' AND w.audio_key IS NOT NULL) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_needed');
  END IF;
  IF EXISTS (SELECT 1 FROM vocab_ai_claims
             WHERE word_id = w.id AND kind = p_kind AND claimed_at > now() - interval '2 minutes') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'in_flight');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('vocab_claim'), hashtext(w.user_id::text || ':' || p_kind));
  SELECT count(*), min(claimed_at) INTO v_n, v_oldest
  FROM (SELECT claimed_at FROM vocab_ai_claims
        WHERE user_id = w.user_id AND kind = p_kind AND claimed_at > now() - interval '24 hours'
        ORDER BY claimed_at DESC LIMIT v_limit) recent;
  IF v_n >= v_limit THEN
    RETURN jsonb_build_object('ok', false, 'error', 'daily_cap', 'retry_at', v_oldest + interval '24 hours');
  END IF;

  INSERT INTO vocab_ai_claims (user_id, kind, word_id) VALUES (w.user_id, p_kind, w.id)
  RETURNING id INTO v_claim;
  RETURN jsonb_build_object('ok', true, 'claim_id', v_claim, 'phrase', w.phrase,
    'phrase_key', w.phrase_key, 'context', w.context, 'origin', w.origin);
END;
$$;
REVOKE ALL ON FUNCTION vocab_claim(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vocab_claim(UUID, TEXT) TO service_role;


-- ── 4. The fill ─────────────────────────────────────────────────────────
-- After the call. p_phrase_key is the key the call was made for: a word whose phrase changed in
-- the meantime is left alone (the answer was for another phrase). Answers { ok, filled, cached,
-- released }:
--   p_model NULL        the call never answered (a network error, a 5xx, a refusal the SDK
--                       threw): the claim is released (a failed call does not count, 0332
--                       section 2) and translation_attempts goes up by one, at most 3
--   p_translation NULL  the model ran and had no translation (not English, not a phrase): the
--                       claim stands (it was paid for) and the word is not retried
--   otherwise           the word gets it while it still has none (source 'ai'), so a learner's
--                       own survives; a lesson_text word also writes the shared cache
CREATE OR REPLACE FUNCTION vocab_fill_translation(
  p_word UUID, p_claim BIGINT, p_phrase_key TEXT, p_translation TEXT, p_model TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  w        vocab_words%ROWTYPE;
  v_tr     TEXT := NULLIF(_notebook_trim(p_translation), '');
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

  IF w.origin = 'lesson_text' AND w.lesson_id IS NOT NULL AND w.context IS NOT NULL THEN
    INSERT INTO vocab_translations (phrase_key, lesson_id, sentence_hash, translation, model)
    VALUES (w.phrase_key, w.lesson_id, _vocab_sentence_hash(w.context), v_tr, p_model)
    ON CONFLICT DO NOTHING;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_cached := v_n > 0;
  END IF;

  IF w.translation IS NULL THEN
    UPDATE vocab_words SET translation = v_tr, translation_source = 'ai', updated_at = now() WHERE id = w.id;
    v_filled := true;
  END IF;
  RETURN jsonb_build_object('ok', true, 'filled', v_filled, 'cached', v_cached, 'released', false);
END;
$$;
REVOKE ALL ON FUNCTION vocab_fill_translation(UUID, BIGINT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vocab_fill_translation(UUID, BIGINT, TEXT, TEXT, TEXT) TO service_role;


-- ── 5. The sweep ────────────────────────────────────────────────────────
-- Words the nightly sweep translates, oldest first: in the word rule, no translation yet, fewer
-- than 3 failed attempts, older than 10 minutes (the request path's turn first), never an
-- imported own note (0332 section 4.2: imported words are sent only when the learner saves or
-- edits them), and no Cyrillic in the phrase (0335: Russian is never sent; lib/vocabulary/
-- translate/request.ts holds the same test).
CREATE OR REPLACE FUNCTION vocab_pending_translations(p_limit INTEGER)
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM vocab_words
  WHERE translation IS NULL
    AND fits_rule
    AND origin <> 'import'
    AND translation_attempts < 3
    -- U+0400 to U+04FF (Cyrillic), written as the characters themselves.
    AND phrase !~ '[Ѐ-ӿ]'
    AND created_at < now() - interval '10 minutes'
  ORDER BY created_at, id
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 1), 1), 500)
$$;
REVOKE ALL ON FUNCTION vocab_pending_translations(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vocab_pending_translations(INTEGER) TO service_role;

-- The cap reads only the last 24 hours; 48 leaves a margin (0332 owner's call 5).
CREATE OR REPLACE FUNCTION vocab_purge_claims()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_n INTEGER;
BEGIN
  DELETE FROM vocab_ai_claims WHERE claimed_at < now() - interval '48 hours';
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$$;
REVOKE ALL ON FUNCTION vocab_purge_claims() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vocab_purge_claims() TO service_role;

COMMIT;
