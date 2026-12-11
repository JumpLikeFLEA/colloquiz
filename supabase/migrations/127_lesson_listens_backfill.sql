-- ============================================================
-- 127_lesson_listens_backfill.sql
--
-- PROG-026 (#387), docs/decisions/0310 Decision 5: learners complete today
-- stay complete. Applied ONLY on the owner's word (an INSERT for existing
-- learners, outside the hosted gate's automatic scope), and on hosted back to
-- back with 128 in one gate session (owner, 2026-12-11), so nobody completes
-- under the old rule in between and misses the backfill.
--
-- Print rule (scripts/board/backlog.mjs, M3 section header), at write time
-- and again before commit:
--   latest migration before this one        -> 126_lesson_listens.sql
--   latest body of the account-delete RPC   -> 126_lesson_listens.sql (not touched)
-- REQUIRES 126 (lesson_listens, _audio_block_ids) and 075's lesson_completion()
-- STILL IN FORCE: it must run before 128 re-emits that function. It reads the
-- current function, so the old rule is not copied here.
--
-- What it writes. For each (learner, lesson) that lesson_completion() reports
-- complete, one row per clip of the version that made it complete:
--   * by exercises: every version of the lesson on which the learner has
--     answered every exercise of that version's own document (075's per-version
--     test; usually one);
--   * otherwise (complete on open, 0143): the lesson's published version.
-- Each row: source = 'backfill' (never a measured listen; the export says
-- so), first_listened_at = the learner's completed_first_at. ON CONFLICT DO
-- NOTHING: a 'played' row recorded since 126 stays as it is.
--
-- Lessons with no clip get no rows. A complete learner on a version with no
-- clip needs none: 128 counts that version complete on its exercises alone.
--
-- The work is a function, _backfill_lesson_listens(), so the verify script
-- (supabase/verify/127_*.sql) exercises this exact code on seeded learners
-- rather than a copy. EXECUTE is revoked from every app role. 128 drops it:
-- once the rule changes, there is nothing left to backfill.
--
-- Safe to re-apply before 128: a second run inserts nothing.
-- ============================================================

BEGIN;

CREATE OR REPLACE FUNCTION _backfill_lesson_listens()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rows INTEGER;
BEGIN
  WITH done AS (
    SELECT c.user_id, c.lesson_id, c.completed_first_at
    FROM lesson_completion(NULL, NULL) c
    WHERE c.complete
  ),
  practice AS (
    SELECT v.id AS version_id, v.lesson_id, b->>'id' AS block_id
    FROM lesson_versions v
    JOIN (SELECT DISTINCT lesson_id FROM done) d ON d.lesson_id = v.lesson_id
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(v.document) = 'array' THEN v.document ELSE '[]'::jsonb END
    ) b
    WHERE b->>'kind' = 'practice' AND b->>'id' IS NOT NULL
    GROUP BY v.id, v.lesson_id, b->>'id'
  ),
  -- Versions whose every exercise the learner answered (an attempt on a
  -- block the version does not hold does not count, as in 075).
  by_exercises AS (
    SELECT d.user_id, p.lesson_id, p.version_id
    FROM done d
    JOIN practice p ON p.lesson_id = d.lesson_id
    LEFT JOIN LATERAL (
      SELECT 1 AS hit FROM lesson_attempts a
      WHERE a.user_id = d.user_id AND a.lesson_version_id = p.version_id AND a.block_id = p.block_id
      LIMIT 1
    ) a ON TRUE
    GROUP BY d.user_id, p.lesson_id, p.version_id
    HAVING count(*) = count(a.hit)
  ),
  completing AS (
    SELECT user_id, lesson_id, version_id FROM by_exercises
    UNION
    SELECT d.user_id, d.lesson_id, l.published_version_id
    FROM done d
    JOIN lessons l ON l.id = d.lesson_id
    WHERE l.published_version_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM by_exercises e WHERE e.user_id = d.user_id AND e.lesson_id = d.lesson_id)
  ),
  ins AS (
    INSERT INTO lesson_listens (user_id, lesson_version_id, block_id, first_listened_at, source)
    SELECT cv.user_id, cv.version_id, a.id, d.completed_first_at, 'backfill'
    FROM completing cv
    JOIN done d ON d.user_id = cv.user_id AND d.lesson_id = cv.lesson_id
    JOIN lesson_versions v ON v.id = cv.version_id
    CROSS JOIN LATERAL _audio_block_ids(v.document) a(id)
    WHERE d.completed_first_at IS NOT NULL
    ON CONFLICT (user_id, lesson_version_id, block_id) DO NOTHING
    RETURNING 1
  )
  SELECT count(*) INTO v_rows FROM ins;

  RETURN v_rows;
END;
$$;

REVOKE ALL ON FUNCTION _backfill_lesson_listens() FROM public, anon, authenticated;

DO $$
BEGIN
  RAISE NOTICE '127: % backfilled listen row(s) inserted', _backfill_lesson_listens();
END;
$$;

COMMIT;
