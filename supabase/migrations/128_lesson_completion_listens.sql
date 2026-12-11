-- ============================================================
-- 128_lesson_completion_listens.sql
--
-- PROG-026 (#387), docs/decisions/0310 Decisions 2-4: audio gates completion.
-- lesson_completion() re-emitted from 075 (its only definition until now).
-- Applied on hosted back to back with 127 in one gate session (owner,
-- 2026-12-11), 127 first.
--
-- Print rule (scripts/board/backlog.mjs, M3 section header), at write time
-- and again before commit:
--   latest migration before this one        -> 127_lesson_listens_backfill.sql
--   latest body of the account-delete RPC   -> 126_lesson_listens.sql (not touched)
-- REQUIRES 075, 126 (lesson_listens, _audio_block_ids).
--
-- The rule, revising 0143 Decision 1:
--   * A version's REQUIRED blocks are its exercises (practice blocks) and its
--     clips (theory blocks of type audio), from that version's own document.
--   * A lesson is complete when SOME version has every exercise answered and
--     every clip listened (lesson_listens, 126). A republish does not
--     un-complete it, as before.
--   * A lesson whose current published version has neither exercises nor
--     clips is complete on open (lesson_opens, 056), as before.
--   * exercises_answered / exercises_total keep counting exercises only (the
--     course page tile, 0310 Decision 6). best_percent is the exercises'
--     score; a version with clips and no exercises completes with NULL, as a
--     lesson completed on open does.
--   * completed_first_at is when the last required block of the completing
--     version was first done, answered or listened.
--
-- The result row is unchanged, so CREATE OR REPLACE suffices and every caller
-- (075's four functions, 078, 080) reads the new rule without re-emission.
--
-- Drops 127's one-off _backfill_lesson_listens() (no data in it).
-- No table change, no row changed. Safe to re-apply.
-- ============================================================

BEGIN;

CREATE OR REPLACE FUNCTION lesson_completion(p_user_id UUID, p_course_ids UUID[])
RETURNS TABLE (
  user_id            UUID,
  lesson_id          UUID,
  exercises_answered INTEGER,
  exercises_total    INTEGER,
  complete           BOOLEAN,
  best_percent       INTEGER,
  completed_first_at TIMESTAMPTZ,
  completed_last_at  TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH scope AS (
    SELECT l.id AS lesson_id, l.published_version_id
    FROM lessons l
    WHERE p_course_ids IS NULL OR l.course_id = ANY (p_course_ids)
  ),
  -- One row per (learner, version, block): its best attempt (the 050 order,
  -- earned / possible) and when it was first and last answered.
  block_best AS (
    SELECT a.user_id, a.lesson_version_id, v.lesson_id, a.block_id,
           min(a.created_at) AS first_at,
           max(a.created_at) AS last_at,
           (array_agg(a.earned   ORDER BY a.earned / a.possible DESC, a.created_at))[1] AS earned,
           (array_agg(a.possible ORDER BY a.earned / a.possible DESC, a.created_at))[1] AS possible
    FROM lesson_attempts a
    JOIN lesson_versions v ON v.id = a.lesson_version_id
    JOIN scope s ON s.lesson_id = v.lesson_id
    WHERE p_user_id IS NULL OR a.user_id = p_user_id
    GROUP BY a.user_id, a.lesson_version_id, v.lesson_id, a.block_id
  ),
  -- 128: the clips each learner has listened to (one row per block, 126).
  listened AS (
    SELECT ll.user_id, ll.lesson_version_id, v.lesson_id, ll.block_id, ll.first_listened_at
    FROM lesson_listens ll
    JOIN lesson_versions v ON v.id = ll.lesson_version_id
    JOIN scope s ON s.lesson_id = v.lesson_id
    WHERE p_user_id IS NULL OR ll.user_id = p_user_id
  ),
  vers AS (
    SELECT lesson_version_id AS version_id FROM block_best
    UNION
    SELECT lesson_version_id FROM listened
    UNION
    SELECT published_version_id FROM scope WHERE published_version_id IS NOT NULL
  ),
  -- The exercises of each version, from that version's own document.
  practice AS (
    SELECT DISTINCT v.id AS version_id, b->>'id' AS block_id
    FROM vers
    JOIN lesson_versions v ON v.id = vers.version_id
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(v.document) = 'array' THEN v.document ELSE '[]'::jsonb END
    ) b
    WHERE b->>'kind' = 'practice' AND b->>'id' IS NOT NULL
  ),
  -- 128: the clips of each version, from that version's own document.
  audio AS (
    SELECT v.id AS version_id, a.block_id
    FROM vers
    JOIN lesson_versions v ON v.id = vers.version_id
    CROSS JOIN LATERAL _audio_block_ids(v.document) a(block_id)
  ),
  totals AS (
    SELECT vers.version_id,
           (SELECT count(*) FROM practice p WHERE p.version_id = vers.version_id)::INTEGER AS n_ex,
           (SELECT count(*) FROM audio a    WHERE a.version_id = vers.version_id)::INTEGER AS n_audio
    FROM vers
  ),
  -- Every required block a learner has done, per version: an exercise
  -- answered or a clip listened. A block the version's document does not
  -- hold does not count.
  done_blocks AS (
    SELECT bb.user_id, bb.lesson_id, bb.lesson_version_id, TRUE AS is_ex,
           bb.first_at, bb.last_at, bb.earned, bb.possible
    FROM block_best bb
    JOIN practice p ON p.version_id = bb.lesson_version_id AND p.block_id = bb.block_id
    UNION ALL
    SELECT li.user_id, li.lesson_id, li.lesson_version_id, FALSE,
           li.first_listened_at, li.first_listened_at, NULL, NULL
    FROM listened li
    JOIN audio a ON a.version_id = li.lesson_version_id AND a.block_id = li.block_id
  ),
  per_version AS (
    SELECT d.user_id, d.lesson_id, d.lesson_version_id,
           (count(*) FILTER (WHERE d.is_ex))::INTEGER     AS answered,
           (count(*) FILTER (WHERE NOT d.is_ex))::INTEGER AS heard,
           t.n_ex, t.n_audio,
           max(d.first_at) AS done_at,
           max(d.last_at)  AS last_at,
           round(100.0 * sum(d.earned) / NULLIF(sum(d.possible), 0))::INTEGER AS pct
    FROM done_blocks d
    JOIN totals t ON t.version_id = d.lesson_version_id
    GROUP BY d.user_id, d.lesson_id, d.lesson_version_id, t.n_ex, t.n_audio
  ),
  -- Per (learner, lesson): a complete version if any (the highest score among
  -- them), else the furthest-along partial one.
  best AS (
    SELECT DISTINCT ON (user_id, lesson_id)
      user_id, lesson_id, answered, n_ex AS total, pct, done_at, last_at, done
    FROM (
      SELECT pv.*,
             (pv.answered = pv.n_ex AND pv.heard = pv.n_audio AND pv.n_ex + pv.n_audio > 0) AS done
      FROM per_version pv
    ) x
    ORDER BY user_id, lesson_id,
             done DESC,
             CASE WHEN done THEN pct END DESC NULLS LAST,
             answered DESC, heard DESC, last_at DESC
  ),
  opens AS (
    SELECT o.user_id, o.lesson_id, o.first_opened_at, o.last_opened_at
    FROM lesson_opens o
    JOIN scope s ON s.lesson_id = o.lesson_id
    WHERE p_user_id IS NULL OR o.user_id = p_user_id
  ),
  pairs AS (
    SELECT user_id, lesson_id FROM best
    UNION
    SELECT user_id, lesson_id FROM opens
  ),
  rated AS (
    SELECT pr.user_id, pr.lesson_id,
           b.answered AS b_answered, b.total AS b_total, b.pct AS b_pct,
           b.done_at AS b_done_at, b.last_at AS b_last_at,
           o.first_opened_at AS o_first, o.last_opened_at AS o_last,
           COALESCE(b.done, FALSE) AS by_blocks,
           (sc.published_version_id IS NOT NULL
             AND COALESCE(ct.n_ex, 0) = 0
             AND COALESCE(ct.n_audio, 0) = 0
             AND o.lesson_id IS NOT NULL) AS by_open,
           COALESCE(ct.n_ex, 0) AS current_total
    FROM pairs pr
    JOIN scope sc ON sc.lesson_id = pr.lesson_id
    LEFT JOIN best b  ON b.user_id = pr.user_id AND b.lesson_id = pr.lesson_id
    LEFT JOIN opens o ON o.user_id = pr.user_id AND o.lesson_id = pr.lesson_id
    LEFT JOIN totals ct ON ct.version_id = sc.published_version_id
  )
  SELECT
    r.user_id, r.lesson_id,
    CASE WHEN r.by_open AND NOT r.by_blocks THEN 0 ELSE COALESCE(r.b_answered, 0) END,
    CASE WHEN r.by_blocks THEN r.b_total
         WHEN r.by_open THEN 0
         ELSE COALESCE(r.b_total, r.current_total) END,
    (r.by_blocks OR r.by_open),
    CASE WHEN r.by_blocks THEN r.b_pct END,
    CASE WHEN r.by_blocks THEN r.b_done_at WHEN r.by_open THEN r.o_first END,
    CASE WHEN r.by_blocks THEN r.b_last_at WHEN r.by_open THEN r.o_last END
  FROM rated r;
$$;

REVOKE ALL ON FUNCTION lesson_completion(UUID, UUID[]) FROM public, anon, authenticated;

-- 127's one-off backfill function: the rule it backfilled for is gone, and a
-- listen recorded from now on is a measured one.
DROP FUNCTION IF EXISTS _backfill_lesson_listens();

COMMIT;
