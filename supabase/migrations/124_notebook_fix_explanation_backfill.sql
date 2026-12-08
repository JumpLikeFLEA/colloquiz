-- 124: backfill the explanation of fix rows copied before 123 (PROG-025, docs/decisions/0300).
--
-- HOSTED ONLY ON THE OWNER'S WORD: it UPDATEs existing rows, which fails the hosted-apply gate's
-- item 4. Applied to the local stack only until then. Without it an old fix simply has no
-- explanation, and /my/notebook shows it as before.
--
-- The selection is 115's (and 123's) exactly: a done, shown, not off-task analysis whose result is
-- an object with a kind; its well-formed errors renumbered from 0 in order; the one mainError names;
-- it must point at its words in the transcript (_notebook_points). On top of that, the error's
-- quote and correction must equal the row's (owner, 2026-12-08), so a row that does not match the
-- analysis it came from stays NULL. Only fix rows with explanation NULL are touched; a row that
-- already has one is never overwritten, so it is safe to re-apply.
--
-- Prints the rows it updated and the fix rows left NULL. Owner's hypothesis, unverified: left NULL
-- is 0 on hosted (AI feedback went live 2026-10-23; no analysis has reached the 6-month purge).

CREATE OR REPLACE FUNCTION _notebook_backfill_fix_explanation(OUT updated INTEGER, OUT left_null INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE notebook_entries n
  SET explanation = m.explanation
  FROM (
    SELECT a.submission_id,
           ok.e->>'quote' AS quote,
           ok.e->>'correction' AS correction,
           left(NULLIF(btrim(ok.e->>'explanation'), ''), 600) AS explanation
    FROM voice_analyses a
    CROSS JOIN LATERAL (
      SELECT e, row_number() OVER (ORDER BY x.n) - 1 AS i
      FROM jsonb_array_elements(
             CASE WHEN jsonb_typeof(a.result->'errors') = 'array'
                  THEN a.result->'errors' ELSE '[]'::jsonb END
           ) WITH ORDINALITY x(e, n)
      WHERE CASE WHEN _notebook_item_ok(e)
                      AND jsonb_typeof(e->'correction') = 'string'
                      AND jsonb_typeof(e->'explanation') = 'string'
                      AND jsonb_typeof(e->'category') = 'string'
                 THEN e->>'category' IN ('grammar', 'vocabulary', 'word_order', 'collocation', 'other')
                 ELSE FALSE END
    ) ok
    WHERE a.status = 'done' AND a.hidden_at IS NULL
      AND jsonb_typeof(a.result) = 'object'
      AND _notebook_text(a.result->'kind') IN ('first', 'final', 'interim')
      AND _notebook_text(a.result->'taskFit') IS DISTINCT FROM 'off_task'
      AND ok.i = _notebook_int(a.result->'mainError')
      AND _notebook_points(a.transcript, ok.e)
  ) m
  WHERE n.kind = 'fix'
    AND n.explanation IS NULL
    AND n.submission_id = m.submission_id
    AND n.quote = m.quote
    AND n.correction = m.correction
    AND m.explanation IS NOT NULL;
  GET DIAGNOSTICS updated = ROW_COUNT;

  SELECT count(*)::integer INTO left_null
  FROM notebook_entries WHERE kind = 'fix' AND explanation IS NULL;
END;
$$;
REVOKE ALL ON FUNCTION _notebook_backfill_fix_explanation() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE r RECORD;
BEGIN
  SELECT * INTO r FROM _notebook_backfill_fix_explanation();
  RAISE NOTICE '124 backfill: % fix rows updated, % fix rows left with no explanation', r.updated, r.left_null;
END;
$$;
