-- ============================================================
-- 144_vocab_speech.sql — VOC-004 (#425, docs/decisions/0350, 0332 section 4.4 "Settled at
-- VOC-004's plan", 0332 section 5.4)
--
-- The pronunciation of a Vocabulary word: Google Cloud Text-to-Speech (en-US-Chirp3-HD-Leda),
-- generated on the server after the word is saved, stored in Supabase Storage. All of it is
-- service role only; the learner's session never reaches these functions.
--
--   bucket vocab-audio      public, audio/mpeg, 256 KB a file; no storage.objects policy for
--                           anon or authenticated, so only the service role writes and nobody
--                           lists. Two kinds of path (0332 4.4):
--                             shared/<sha256(phrase_key:voice)>.mp3   a lesson_text word, one
--                                                                     vocab_audio row, shared
--                             private/<uuid>.mp3                      a typed or fix word (an
--                                                                     import once edited), that
--                                                                     word only
--   the ledger              provider 'google', feature 'vocab_speech', a characters column
--                           (Google bills per character, 0350 Decision 3)
--   speech_attempts         failed generations; the sweep stops after 3 (owner, 2026-12-22)
--   vocab_audio_for         the shared clip already made for a phrase, if any (costs nothing)
--   vocab_fill_audio        after the call: fills the word (a shared clip every lesson_text word
--                           with that phrase), or answers stale; a failure releases the claim
--   vocab_pending_audio     the retry sweep's list
--   vocab_orphan_audio      private objects no word references, for the sweep to remove
--
-- A private clip is deleted with its word or the account by the server, through the Storage API
-- (SQL cannot delete a storage object): the actions read the word's audio_key under the
-- learner's own session before vocab_delete / vocab_edit, and the account-delete route before
-- delete_my_account; the sweep is the backstop (0350). So none of those three is re-emitted.
--
-- Print rule (scripts/board/backlog.mjs, M3 section header), at write time and again before
-- commit:
--   latest migration before this one        -> 143_vocab_meaning_example.sql
--   latest body of the account-delete RPC   -> 136_vocabulary.sql (not re-emitted: no new table
--                                              holds a user id; vocab_words, which carries
--                                              audio_key, is already deleted there, and the
--                                              route removes the private objects)
-- Re-emitted bodies, each from its latest definition:
--   record_provider_usage   104 (a trailing p_characters DEFAULT NULL; the old ten-argument
--                                signature is dropped, so named calls still bind and none is
--                                ambiguous)
--   admin_usage_summary     104 (dropped and re-created: its result gains characters)
--   vocab_reset_attempts    143 (also resets speech_attempts)
-- REQUIRES 104 (provider_usage_events, is_admin), 129 and 138 (the feature CHECK's last
-- definition), 136 (vocab_words, vocab_audio, vocab_ai_claims), 138 (vocab_ai_claims.word_id,
-- the vocab_reset_attempts trigger), 143 (extra_attempts, meaning/example sources).
--
-- Not destructive: a new bucket row, ADD COLUMN IF NOT EXISTS (nullable, or with a constant
-- default), widened CHECKs whose old values all remain valid (every existing ledger row has
-- characters NULL), new functions and an index, re-emitted functions. The DROP FUNCTIONs are of
-- this migration's own re-created functions. No row is updated or deleted. Safe to re-apply:
-- ON CONFLICT / IF NOT EXISTS / CREATE OR REPLACE / DROP ... IF EXISTS.
-- ============================================================

BEGIN;

-- ── 1. The bucket ───────────────────────────────────────────────────────
-- No policy on storage.objects names this bucket: a public bucket serves an object by its URL
-- without one, and without one no user session can insert, update, delete or list.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('vocab-audio', 'vocab-audio', TRUE, 262144, ARRAY['audio/mpeg'])   -- 256 KiB
ON CONFLICT (id) DO UPDATE
  SET public             = EXCLUDED.public,
      file_size_limit    = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;


-- ── 2. The ledger ───────────────────────────────────────────────────────
ALTER TABLE provider_usage_events ADD COLUMN IF NOT EXISTS characters INTEGER CHECK (characters >= 0);

ALTER TABLE provider_usage_events DROP CONSTRAINT IF EXISTS provider_usage_events_provider_check;
ALTER TABLE provider_usage_events ADD CONSTRAINT provider_usage_events_provider_check
  CHECK (provider IN ('anthropic', 'assemblyai', 'google'));

ALTER TABLE provider_usage_events DROP CONSTRAINT IF EXISTS provider_usage_events_feature_check;
ALTER TABLE provider_usage_events ADD CONSTRAINT provider_usage_events_feature_check
  CHECK (feature IN ('voice_analysis', 'course_import', 'writing_analysis', 'vocab_translation', 'vocab_speech'));

-- Claude rows carry tokens only; AssemblyAI rows audio seconds only; Google rows characters only.
ALTER TABLE provider_usage_events DROP CONSTRAINT IF EXISTS provider_usage_shape;
ALTER TABLE provider_usage_events ADD CONSTRAINT provider_usage_shape CHECK (
  (provider = 'anthropic' AND audio_seconds IS NULL AND characters IS NULL)
  OR (provider = 'assemblyai' AND input_tokens IS NULL AND output_tokens IS NULL
      AND cache_write_tokens IS NULL AND cache_read_tokens IS NULL AND characters IS NULL)
  OR (provider = 'google' AND input_tokens IS NULL AND output_tokens IS NULL
      AND cache_write_tokens IS NULL AND cache_read_tokens IS NULL AND audio_seconds IS NULL)
);

DROP FUNCTION IF EXISTS record_provider_usage(TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, INTEGER, INTEGER, NUMERIC, TEXT);
CREATE OR REPLACE FUNCTION record_provider_usage(
  p_provider           TEXT,
  p_feature            TEXT,
  p_model              TEXT,
  p_step               TEXT,
  p_input_tokens       INTEGER,
  p_output_tokens      INTEGER,
  p_cache_write_tokens INTEGER,
  p_cache_read_tokens  INTEGER,
  p_audio_seconds      NUMERIC,
  p_outcome            TEXT,
  p_characters         INTEGER DEFAULT NULL
)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  INSERT INTO provider_usage_events (
    provider, feature, model, step, input_tokens, output_tokens,
    cache_write_tokens, cache_read_tokens, audio_seconds, outcome, characters
  ) VALUES (
    p_provider, p_feature, p_model, p_step, p_input_tokens, p_output_tokens,
    p_cache_write_tokens, p_cache_read_tokens, p_audio_seconds, p_outcome, p_characters
  );
$$;
REVOKE ALL ON FUNCTION record_provider_usage(TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, INTEGER, INTEGER, NUMERIC, TEXT, INTEGER)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION record_provider_usage(TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, INTEGER, INTEGER, NUMERIC, TEXT, INTEGER)
  TO service_role;

DROP FUNCTION IF EXISTS admin_usage_summary(TIMESTAMPTZ, TIMESTAMPTZ);
CREATE OR REPLACE FUNCTION admin_usage_summary(p_from TIMESTAMPTZ, p_to TIMESTAMPTZ)
RETURNS TABLE (
  day                DATE,
  provider           TEXT,
  feature            TEXT,
  model              TEXT,
  outcome            TEXT,
  calls              INTEGER,
  unknown_calls      INTEGER,
  input_tokens       BIGINT,
  output_tokens      BIGINT,
  cache_write_tokens BIGINT,
  cache_read_tokens  BIGINT,
  audio_seconds      NUMERIC,
  characters         BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
BEGIN
  IF auth.uid() IS NULL OR NOT is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  SELECT
    (e.occurred_at AT TIME ZONE 'UTC')::DATE,
    e.provider,
    e.feature,
    e.model,
    e.outcome,
    count(*)::INTEGER,
    -- A Claude call with no token counts: the SDK dropped its usage (0207 Decision 4).
    count(*) FILTER (WHERE e.provider = 'anthropic' AND e.input_tokens IS NULL)::INTEGER,
    COALESCE(sum(e.input_tokens), 0)::BIGINT,
    COALESCE(sum(e.output_tokens), 0)::BIGINT,
    COALESCE(sum(e.cache_write_tokens), 0)::BIGINT,
    COALESCE(sum(e.cache_read_tokens), 0)::BIGINT,
    COALESCE(sum(e.audio_seconds), 0)::NUMERIC,
    COALESCE(sum(e.characters), 0)::BIGINT
  FROM provider_usage_events e
  WHERE e.occurred_at >= p_from AND e.occurred_at < p_to
  GROUP BY 1, 2, 3, 4, 5
  ORDER BY 1, 2, 3, 4, 5;
END;
$$;
REVOKE ALL ON FUNCTION admin_usage_summary(TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION admin_usage_summary(TIMESTAMPTZ, TIMESTAMPTZ) TO authenticated;


-- ── 3. Failed generations ───────────────────────────────────────────────
-- The sweep stops after 3; a hand reset to 0 allows a retry (owner, 2026-12-22).
ALTER TABLE vocab_words ADD COLUMN IF NOT EXISTS speech_attempts SMALLINT NOT NULL DEFAULT 0
  CHECK (speech_attempts BETWEEN 0 AND 3);

-- The orphan sweep's anti-join and the shared fill read audio_key.
CREATE INDEX IF NOT EXISTS vocab_words_audio_key ON vocab_words (audio_key) WHERE audio_key IS NOT NULL;

-- Re-emitted from 143. 144: a changed phrase's failed speech attempts no longer count either.
CREATE OR REPLACE FUNCTION vocab_reset_attempts()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF _vocab_phrase_key(NEW.phrase) IS DISTINCT FROM _vocab_phrase_key(OLD.phrase) THEN
    NEW.translation_attempts := 0;
    NEW.extra_attempts := 0;
    NEW.speech_attempts := 0;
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


-- ── 4. The paths ────────────────────────────────────────────────────────
-- The one shared path for a phrase and a voice; lib/vocabulary/speech/clipPath.ts mirrors it
-- (the "path cases" block of supabase/verify/144_vocab_speech.sql is asserted on both sides).
CREATE OR REPLACE FUNCTION _vocab_shared_audio_path(p_phrase_key TEXT, p_voice TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT 'shared/' || encode(sha256(convert_to(p_phrase_key || ':' || p_voice, 'UTF8')), 'hex') || '.mp3'
$$;
REVOKE ALL ON FUNCTION _vocab_shared_audio_path(TEXT, TEXT) FROM PUBLIC, anon, authenticated;

-- The shared clip already made for a phrase and voice, or NULL. Read before any claim: a phrase
-- already voiced, by anyone, costs nothing (0332 section 5.4).
CREATE OR REPLACE FUNCTION vocab_audio_for(p_phrase_key TEXT, p_voice TEXT)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT path FROM vocab_audio WHERE phrase_key = p_phrase_key AND voice = p_voice
$$;
REVOKE ALL ON FUNCTION vocab_audio_for(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vocab_audio_for(TEXT, TEXT) TO service_role;


-- ── 5. The fill ─────────────────────────────────────────────────────────
-- After the call. p_phrase_key is the key the clip was made for. Answers { ok, result }:
--   released   p_path NULL: the generation failed. The claim (if any) is released (a failed
--              generation does not count, 0332 section 5.4), and speech_attempts goes up by one,
--              at most 3, while the word still has that phrase
--   filled     the word now has the clip
--   done       the word already had a clip: a private upload is the caller's to delete
--   stale      the word is gone or its phrase changed: a private upload is the caller's to
--              delete; a shared upload is left unrecorded and is overwritten by the next one
-- A shared path must be _vocab_shared_audio_path's and its word lesson_text; a private path is
-- private/<uuid>.mp3 and its word anything but lesson_text (bad_path otherwise, before anything
-- is written, so a typed or fix word never writes the shared store, 0332 4.4). p_bytes may be
-- NULL only when the shared clip is already recorded (vocab_audio_for found it).
CREATE OR REPLACE FUNCTION vocab_fill_audio(
  p_word UUID, p_claim BIGINT, p_phrase_key TEXT, p_voice TEXT, p_path TEXT, p_bytes INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  w        vocab_words%ROWTYPE;
  v_shared BOOLEAN;
  v_n      INTEGER;
BEGIN
  SELECT * INTO w FROM vocab_words WHERE id = p_word FOR UPDATE;

  IF p_path IS NULL THEN
    IF p_claim IS NOT NULL THEN
      DELETE FROM vocab_ai_claims WHERE id = p_claim AND kind = 'speech' AND word_id = p_word;
    END IF;
    UPDATE vocab_words SET speech_attempts = LEAST(speech_attempts + 1, 3)
    WHERE id = p_word AND phrase_key = p_phrase_key;
    RETURN jsonb_build_object('ok', true, 'result', 'released');
  END IF;

  v_shared := p_path = _vocab_shared_audio_path(p_phrase_key, p_voice);
  IF NOT v_shared AND p_path !~ '^private/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.mp3$' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'bad_path');
  END IF;

  IF w.id IS NULL OR w.phrase_key IS DISTINCT FROM p_phrase_key THEN
    RETURN jsonb_build_object('ok', true, 'result', 'stale');
  END IF;
  IF (w.origin = 'lesson_text') IS DISTINCT FROM v_shared THEN
    RETURN jsonb_build_object('ok', false, 'error', 'bad_path');
  END IF;
  IF w.audio_key IS NOT NULL THEN
    RETURN jsonb_build_object('ok', true, 'result', 'done');
  END IF;

  IF v_shared THEN
    IF NOT EXISTS (SELECT 1 FROM vocab_audio WHERE phrase_key = p_phrase_key AND voice = p_voice) THEN
      IF p_bytes IS NULL OR p_bytes <= 0 THEN
        RETURN jsonb_build_object('ok', false, 'error', 'bad_bytes');
      END IF;
      INSERT INTO vocab_audio (phrase_key, voice, path, bytes)
      VALUES (p_phrase_key, p_voice, p_path, p_bytes)
      ON CONFLICT DO NOTHING;
    END IF;
    UPDATE vocab_words SET audio_key = p_path
    WHERE phrase_key = p_phrase_key AND origin = 'lesson_text' AND audio_key IS NULL;
  ELSE
    UPDATE vocab_words SET audio_key = p_path WHERE id = w.id;
  END IF;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN jsonb_build_object('ok', true, 'result', 'filled', 'words', v_n);
END;
$$;
REVOKE ALL ON FUNCTION vocab_fill_audio(UUID, BIGINT, TEXT, TEXT, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vocab_fill_audio(UUID, BIGINT, TEXT, TEXT, TEXT, INTEGER) TO service_role;


-- ── 6. The sweep ────────────────────────────────────────────────────────
-- Words the nightly sweep voices, oldest first: in the word rule, no clip yet, fewer than 3
-- failed attempts, older than 10 minutes (the request path's turn first), never an imported own
-- note (0332 section 4.2), and no Cyrillic in the phrase (an English voice is never given
-- Russian; lib/vocabulary/speech/request.ts holds the same test).
-- Each learner is listed at most as many words as their speech cap still allows (the speech
-- claims of the last 24 hours, counted as vocab_claim counts them), so a learner at the cap is
-- not listed at all and one learner's backlog cannot fill the batch. Measured locally before this
-- rule: the first sweep listed 200 words, 50 voiced and 150 refused 'daily_cap', all from one
-- learner with 1,000 pending words, and no other learner was reached (VOC-004 handoff, 2026-12-23).
CREATE OR REPLACE FUNCTION vocab_pending_audio(p_limit INTEGER)
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH pending AS (
    SELECT id, user_id, created_at,
           row_number() OVER (PARTITION BY user_id ORDER BY created_at, id) AS n
    FROM vocab_words
    WHERE audio_key IS NULL
      AND fits_rule
      AND origin <> 'import'
      AND speech_attempts < 3
      -- U+0400 to U+04FF (Cyrillic), written as the characters themselves.
      AND phrase !~ '[Ѐ-ӿ]'
      AND created_at < now() - interval '10 minutes'
  ), used AS (
    SELECT c.user_id, count(*) AS n
    FROM vocab_ai_claims c
    WHERE c.kind = 'speech'
      AND c.claimed_at > now() - interval '24 hours'
      AND c.user_id IN (SELECT user_id FROM pending)
    GROUP BY c.user_id
  )
  SELECT p.id FROM pending p
  LEFT JOIN used u ON u.user_id = p.user_id
  WHERE p.n <= vocab_ai_daily_limit() - COALESCE(u.n, 0)
  ORDER BY p.created_at, p.id
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 1), 1), 500)
$$;
REVOKE ALL ON FUNCTION vocab_pending_audio(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vocab_pending_audio(INTEGER) TO service_role;

-- Private objects that no word references, older than an hour (an upload whose fill has not run
-- yet is not an orphan). The sweep removes them through the Storage API. Shared clips are never
-- listed: they hold no link to anyone and are kept (policy 1.19 section 7).
CREATE OR REPLACE FUNCTION vocab_orphan_audio(p_limit INTEGER)
RETURNS SETOF TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT o.name FROM storage.objects o
  WHERE o.bucket_id = 'vocab-audio'
    AND o.name LIKE 'private/%'
    AND o.created_at < now() - interval '1 hour'
    AND NOT EXISTS (SELECT 1 FROM vocab_words w WHERE w.audio_key = o.name)
  ORDER BY o.created_at, o.name
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 1), 1), 1000)
$$;
REVOKE ALL ON FUNCTION vocab_orphan_audio(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vocab_orphan_audio(INTEGER) TO service_role;

COMMIT;
