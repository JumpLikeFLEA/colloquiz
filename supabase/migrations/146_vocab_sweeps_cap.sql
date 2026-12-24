-- ============================================================
-- 146_vocab_sweeps_cap.sql — VOC-015 (#440)
--
-- The translation sweep's list (vocab_pending_translations, latest in 138) and the extras
-- sweep's list (vocab_pending_extras, latest in 143) take each learner only up to what their
-- daily cap still allows: vocab_ai_daily_limit() minus the learner's 'translation' and
-- 'extras' claims of the last 24 hours, the two kinds vocab_claim (143) counts together. The
-- same rule as the speech sweep's list (vocab_pending_audio, 144, commit 78c7913).
--
-- Measured on the local stack before this migration (VOC-015 evidence on #440; script: one
-- learner with 1,000 waiting words and 3 learners with 3 each, each sweep simulated as
-- runTranslationSweep does it, list 200 then vocab_claim each): the translation sweep listed
-- 200, claimed 50, refused 150 'daily_cap', and reached 1 of the 4 learners; the extras sweep
-- the same, 200 / 50 / 150 / 1 of 4.
--
-- Each body is re-emitted from its latest one with only the allowance added. Not destructive:
-- two CREATE OR REPLACE FUNCTIONs with the same signatures, return types and grants.
-- ============================================================


-- ── 1. The translation sweep (re-emitted from 138) ──────────────────────
-- Words the nightly sweep translates, oldest first: in the word rule, no translation yet, fewer
-- than 3 failed attempts, older than 10 minutes (the request path's turn first), never an
-- imported own note (0332 section 4.2: imported words are sent only when the learner saves or
-- edits them), and no Cyrillic in the phrase (0335: Russian is never sent; lib/vocabulary/
-- translate/request.ts holds the same test).
-- 146: each learner is listed at most as many words as their cap still allows (translation and
-- extras claims of the last 24 hours, counted as vocab_claim counts them), so a learner at the
-- cap is not listed and one learner's backlog cannot fill the batch.
CREATE OR REPLACE FUNCTION vocab_pending_translations(p_limit INTEGER)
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
    WHERE translation IS NULL
      AND fits_rule
      AND origin <> 'import'
      AND translation_attempts < 3
      -- U+0400 to U+04FF (Cyrillic), written as the characters themselves.
      AND phrase !~ '[Ѐ-ӿ]'
      AND created_at < now() - interval '10 minutes'
  ), used AS (
    SELECT c.user_id, count(*) AS n
    FROM vocab_ai_claims c
    WHERE c.kind IN ('translation', 'extras')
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
REVOKE ALL ON FUNCTION vocab_pending_translations(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vocab_pending_translations(INTEGER) TO service_role;


-- ── 2. The extras sweep (re-emitted from 143) ───────────────────────────
-- Words the sweep sends for extras, oldest first: in the rule, with a translation, neither field,
-- fewer than 3 failed extras calls, never an imported own note, no Cyrillic in the phrase (0335),
-- and no live list entry carrying either value (vocab_extras_from_lists copies those instead).
-- 146: the same per-learner allowance as section 1, from the same shared count.
CREATE OR REPLACE FUNCTION vocab_pending_extras(p_limit INTEGER)
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH pending AS (
    SELECT w.id, w.user_id, w.created_at,
           row_number() OVER (PARTITION BY w.user_id ORDER BY w.created_at, w.id) AS n
    FROM vocab_words w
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
  ), used AS (
    SELECT c.user_id, count(*) AS n
    FROM vocab_ai_claims c
    WHERE c.kind IN ('translation', 'extras')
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
REVOKE ALL ON FUNCTION vocab_pending_extras(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vocab_pending_extras(INTEGER) TO service_role;
