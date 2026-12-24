# 0359 — The translation and extras sweeps list each learner only up to their cap

VOC-015 (#440), 2026-12-24. Decided unattended under `--no-approval`.

## Context

`vocab_pending_translations` (138) and `vocab_pending_extras` (143) listed words oldest-first
with no per-learner limit, while `vocab_claim` (143) refuses a learner's 51st 'translation' or
'extras' claim in 24 hours. The speech sweep had the same shape and was fixed in 144 (78c7913,
0350 "Built").

Measured on the local stack before the change (one learner with 1,000 waiting words, 3 learners
with 3 each; each sweep simulated as `runTranslationSweep` does it: list 200, then `vocab_claim`
each id in order; script kept in the session scratchpad, its output in the evidence comment on
#440):

| sweep | listed | claimed | refused daily_cap | learners claimed for |
|---|---|---|---|---|
| translation, before | 200 | 50 | 150 | 1 of 4 |
| extras, before | 200 | 50 | 150 | 1 of 4 |
| translation, after 146 | 110 (59 fixture, 51 other local rows) | 59 | 0 | 4 of 4 |
| extras, after 146 | 65 (59 fixture, 6 other local rows) | 59 | 0 | 4 of 4 |

## Decision

1. Migration 146 re-emits both functions from their latest bodies with the 144 allowance:
   `vocab_ai_daily_limit()` minus the learner's 'translation' and 'extras' claims of the last 24
   hours. Both kinds count in both lists because `vocab_claim` counts them together; speech
   claims do not.
2. The measurement simulates the sweep in SQL (list, then `vocab_claim`), not through the real
   pipeline with Claude. The starvation is decided entirely by the list and the claim, both SQL;
   the Claude call after a successful claim cannot change which words were listed or refused, and
   a real run would have spent 50+ model calls on the local key to show the same counts.

## Revisit if

- `vocab_claim` changes which kinds share a count, or the cap becomes per kind: the `used`
  CTE in both lists must follow it.
- The sweep starts claiming in parallel: the allowance is read once per list, so concurrent
  request-path claims can still make a few listed words refuse; harmless (they are retried next
  night), but it would show as `capped` in the sweep summary.
