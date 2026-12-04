# 0286 — record_lesson_open never writes an earlier last_opened_at (migration 121)

Date: 2026-12-04. Card: OPS-055 (#367). Migration 121. Verify script `supabase/verify/121_lesson_open_race.sql`.

## Context

The dev server logged, from a signed-in learner opening a lesson for the first
time, `new row for relation "lesson_opens" violates check constraint
"lesson_opens_check"` from `recordLessonOpen` (`lib/lessonPlayer/lessonOpen.ts`).

`lesson_opens` (056) has `CHECK (last_opened_at >= first_opened_at)`.
`record_lesson_open`, its only writer and defined only in 056
(`rg -l record_lesson_open supabase/migrations` prints one file), upserts with
`ON CONFLICT ... DO UPDATE SET last_opened_at = NOW()`. `NOW()` is the
transaction's start time. When two calls overlap on a lesson the user has never
opened, the one that started second can insert the row first; the first then
takes the conflict branch and writes a `last_opened_at` earlier than the stored
`first_opened_at`.

Reproduced on the local stack (2026-12-04), session A `begin; pg_sleep(2);
<upsert>; commit;`, session B the same upsert 0.7 s later: A failed with
"Failing row contains (1, 2026-12-04 13:03:07.130125+00, 2026-12-04
13:03:06.381352+00)". The verify script's case (3), run against 056's body
before 121 was applied, printed `ERR:23514` (check_violation).

Assumption, not measured: in dev the two overlapping calls come from React
Strict Mode mounting `LessonPlayer` twice; in production it needs two tabs
opening the same new lesson at once.

Impact: nothing is lost (the other call records the open; the player only
logs the error).

## Options

- A. `last_opened_at = GREATEST(lesson_opens.last_opened_at, NOW())`. One line,
  no table change; the stored value can only move forward.
- B. `clock_timestamp()` instead of `NOW()`. Narrows the window but does not
  close it: the inserting transaction's `first_opened_at` default is still its
  own `NOW()`, and commit order is not call order.
- C. Drop or relax the check. Throws away an invariant the learners page and
  the export rely on.
- D. De-duplicate the call in the player. Removes the dev symptom only; two
  tabs still race.

## Decision

A. 121 re-emits `record_lesson_open` from 056 verbatim except that line, with
the same `SECURITY DEFINER`, `SET search_path = public` and REVOKE/GRANT. No
table change, no row changed; safe to re-apply.

Measured on the local stack after 121: applied twice (both `COMMIT`); verify
prints `121 PASS: record_lesson_open full protocol`, leaves 0 seeded rows;
the two-session race against the real function, both calls committed and the
row kept `last_opened_at = first_opened_at` (13:07:28.375502+00 both). 068,
107 and 112's verify scripts (the ones that seed `lesson_opens`) still PASS.
`npm run check` exit 0; `npm test` 265 files, 3137 tests passed, exit 0.

Hosted, through the gate (2026-12-04):
- Before: `migration list --linked` matched 001-120, 121 pending. Probe:
  `lesson_opens`, `lesson_versions`, `can_read_lesson(uuid)` and the check all
  exist; `record_lesson_open` SECURITY DEFINER, `search_path=public`, body
  without `GREATEST`; EXECUTE anon false, authenticated true; 25 rows, 0 with
  `last_opened_at < first_opened_at`.
- Applied with `db query --linked -f` (exit 0), recorded with
  `migration repair --status applied 121 --linked`; the list then matched
  001-121.
- After: body contains the `GREATEST` line, its md5 (`265bffd5...`) equals the
  local one; security settings and EXECUTE grants unchanged; 25 rows.
- Verify: the CLI prints no NOTICE lines (as in 0279, 0283); the script ran
  with exit 0, and a scratch copy whose PASS line raises printed
  `P0001: 121 PASS: record_lesson_open full protocol`. Afterwards 0
  `@verify.test` users, 0 `v121-c` courses, `lesson_opens` 25 (25 before).

## Revisit if

`lesson_opens` gains a writer other than `record_lesson_open`, or a column
whose value depends on the call's own time (the same race would apply to it).
