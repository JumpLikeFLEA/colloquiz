# 0330 — A clip heard means "started" (PROG-027)

2026-12-17, PROG-027 (#390), `work on PROG-027 --no-approval`. The plan stopped at the card's
own "stop and ask" (a re-emitted function); the owner chose A, B and C below as recommended
and said to apply 135 to hosted after the push. Migration 135. Follows 0310 Decision 6 and 0311
"Observations for PLAY-027".

## Context

`get_course_attempt_summary` (075) returned a lesson only when it was complete or had an
exercise answered. An audio-only lesson with 1 of 2 clips heard had no row, so the course row,
the hero's Continue and `/my` could not show it as started. `anonAttemptSummary` mirrored the
server on purpose. Measured before the change: `supabase/verify/135_attempt_summary_listens.sql`
against the 075 body failed on its first case ("got none, want audio:false/0/0/-").

## Decisions

1. **A (owner): filter-only re-emit, no new column.** `get_course_attempt_summary` keeps its
   result row; its filter gains "the caller listened to a clip of this lesson, on a version
   whose own document holds that clip" (`_audio_block_ids`, as 128 matches clips). A row now
   means "started". `lesson_completion()` is untouched, so "complete" still has one definition;
   `exercises_answered` / `exercises_total` still count exercises only. Rejected: a
   `clips_listened` column (DROP + CREATE of the function, a wider TS shape) — nothing reads a
   clip count today.
2. **B (owner): the row says "Started" / «Начат».** `lessonRowProgress` reports every
   non-complete row as in progress; `LessonListItem` shows "N of M exercises" when an exercise
   is answered and "Started" otherwise, in the same muted chip. "0 of 0 exercises" would read
   as no progress. The anonymous row still gets no chip (0179: nothing is inserted into the
   flow); its change is the hero CTA, which turns to "Continue: …".
3. **C (owner): mixed lessons too.** A mixed lesson with a clip heard and no exercise answered
   is started ("Started", `exercises_answered` 0 of its exercises).
4. **`pickContinueLesson`: engaged = any row in the summary.** Equivalent to the old rule plus
   "a clip heard", because the summary only holds complete or started lessons.
5. **`/my` lists a course once a clip of it is heard** (decided unattended). `/my` lists a
   course with any summary row (`learnerHomeData.ts`, `attempted`); listening to a clip is
   starting the course, so this follows the rule rather than being special-cased away.
6. **Fixed a pre-existing overflow at 360px** (decided unattended). Measured on the local stack:
   with a long lesson title as the Continue target, the course page measured
   `scrollWidth/innerWidth` 600/360 and `/my` 540/360, for a learner engaged through an exercise
   (a path this card does not change) as well as through a clip. Cause: the hero column
   (`CourseHero.tsx`) and `/my`'s course `li` are grid items without `min-w-0`, so the phone
   column took the label's full width and the recorded "one truncated line" (PROG-003 entry,
   0179) never truncated. `min-w-0` on both, `max-w-full` on the CTA wrapper; 360/360 after.
   Absorbed rather than split into a card because this card's 360 acceptance could not pass
   without it and the fix restores a recorded decision.

## Hosted

**135 applied 2026-12-17** through the gate, after the owner pushed 3f48c49.

- Before: `migration list --linked` showed 134 as the latest applied and 135 pending; every
  object 135 requires existed (`lesson_completion` with listens, `_audio_block_ids`,
  `lesson_listens`); `get_course_attempt_summary` was the 075 body (no `lesson_listens`), anon
  could not execute it and authenticated could.
- Applied with `db query --linked -f` (exit 0) and recorded with `migration repair --status
  applied 135`.
- After: the body references `lesson_listens`, the grants are unchanged, the latest recorded
  version is 135.
- The verify script exited 0 on hosted (the CLI prints no NOTICE lines; a raised FAIL exits 1,
  as for 125 and 126). Nothing seeded remains: 0 `v135-` users, 0 `v135` courses, 0 of their
  listen rows.

## Revisit if

- Something needs a clip count on the course page (then add the column, Decision 1's
  rejected option).
- The anonymous course row gets reserved space for pills (0179), which would give the anonymous
  visitor the "Started" chip as well.
