# 0311 — Lesson listens: storage, backfill and the claim path

Status: decided while building PROG-026 (#387), 2026-12-11. Points 1, 2, 4 and 5 are the
owner's answers to the card's plan (2026-12-11); the rest were decided during the work.
Implements docs/decisions/0310 Decisions 2–5 in SQL. PLAY-027 builds the player side.

## Context

0310 makes every audio clip a required block of a lesson. The server needed a record of who
heard which clip, a completion rule that reads it, a way to keep learners complete today
complete, and a way for clips heard before sign-up to reach the account the way attempts do
(0048).

## Decisions

1. **Three migrations, applied in order: 126 → 127 → 128.**
   - 126 adds `lesson_listens`, `record_lesson_listen`, `lessons.published_audio_count`, and the
     claim and delete changes. It does not change the rule.
   - 127 is the backfill, applied only on the owner's word.
   - 128 re-emits `lesson_completion()`.

   127 calls the CURRENT `lesson_completion()`, so the old rule is not copied anywhere. On
   hosted, 127 and 128 are applied back to back in one gate session (owner), so nobody
   completes under the old rule in between and misses the backfill.
2. **The audio count is worked out in SQL at publish.** `publish_lesson` keeps its signature
   and counts the clips of the version it publishes, using `_audio_block_ids(document)`. That
   function is the one SQL reading of "a clip": a top-level block with `kind = 'theory'` and
   `type = 'audio'`. The client sends nothing new and the route is unchanged.
3. **The backfill lives in a function, `_backfill_lesson_listens()`.** 127 creates and calls
   it, and 128 drops it. The verify script for 127 calls the same function on seeded learners,
   so it tests the migration's own code rather than a copy.
   - Which version gets rows: every version on which the learner answered every exercise. For a
     lesson completed on open, its published version.
   - A lesson with no clip gets no rows.
4. **`source` column, `'played' | 'backfill'`** (owner). A backfilled row is never presented as a
   measured listen: the account export carries the column. `record_lesson_listen` always writes
   `'played'` and never changes an existing row, so a backfilled row stays `'backfill'`.
5. **The claim path makes the same audio-block check** (owner). The pending-claims payload stays
   one array, and a listen travels as `{kind: "listen", lesson_version_id, block_id}`.
   - `record_lesson_attempts` (048) already skips any element without an `attempt_id`, so it is
     not re-emitted.
   - `claim_pending_claim` (latest body re-derived: 049 is its only definition) records each
     listen element by calling `record_lesson_listen` itself, so a forged payload meets the same
     read and audio-block checks as a direct call. Shown in `supabase/verify/126_*.sql`
     section 5.
6. **What gives way under the 16 KB payload cap** (`lib/lessonPlayer/claimPayload.ts`): first
   the attempts' stored answers (as before), then the oldest listens. Attempts are never
   dropped. The test shows the store's maximum of 500 listens plus an attempt fits.
7. **The upload in the same browser removes refused listens** (`uploadPendingListens`).
   Retrying a refusal cannot succeed: an anonymous visitor can only have heard a clip it could
   read. A transport error keeps everything not yet sent, and the RPC is idempotent.
8. **The anonymous store and the claim wiring are this card's** (owner). `alliengll.listens.v1`,
   `recordAnonListen`, `readAnonListens` and `recordLessonListen` exist for PLAY-027 to call.
   PLAY-027's acceptance lines in `scripts/board/backlog.mjs` say so.
9. **The account export gains `lesson_listens`** (owner): each row with its lesson, course and
   `source`.

## Observations for PLAY-027 (not changed here)

- `get_course_attempt_summary` (075) returns a lesson only when it is complete or has an
  exercise answered. An audio-only lesson where 1 of 2 clips was heard is therefore absent from
  it. The course tile counts exercises (0310 Decision 6), so this matches today's rule, but the
  course row cannot show "in progress" for it from this function. (Resolved by PROG-027,
  migration 135, docs/decisions/0330.)
- `RegistrationOffer` is mounted only after a scored, completed lesson
  (`LessonCompletion.tsx:125`, `score.status === "scored"`). An anonymous learner who finishes
  an audio-only lesson never sees it, so the claim path carries their listens only if they sign
  up after a scored lesson.

## Hosted

- **126 applied 2026-12-11** through the gate, on the owner's word (it fills
  `published_audio_count` on existing rows).
  - Before: the latest applied migration was 125; nothing 126 creates existed; every object it
    requires existed; `delete_my_account` was the 125 body.
  - Applied with `db query --linked -f` and recorded with `migration repair --status applied 126`.
  - After: the table, `_audio_block_ids` and `record_lesson_listen` exist, and the re-emitted
    bodies are the new ones. 107 of 161 published lessons have clips, 292 in all, and 0 lessons
    disagree with their documents.
  - The verify script exited 0. The CLI prints no NOTICE lines, and a raised FAIL exits 1 (as
    for 125, 0307). Nothing seeded remains: 0 `@verify.test` users, 0 `v126` courses, 0 listen
    rows, 0 pending claims.
- **127 and 128 were held, found at the gate.** The production player did not record listens
  yet (PLAY-027). With 128 live, a learner starting any of those 107 lessons could never
  complete it. They went to hosted back to back, in the same sitting as PLAY-027's push. That
  was the owner's back-to-back condition, moved later.
- **127 and 128 applied 2026-12-11**, back to back, after PLAY-027 (205689e) was pushed and its
  Vercel deployment reported success.
  - Local first: 075's `lesson_completion` was restored on the local stack to rehearse the
    hosted order. 127 was applied twice, and PASS-127 (11 cells) printed after each run. 128 was
    applied twice, then PASS-128 (23 cells), PASS-126 (56 cells), and the 073, 078 and 083
    verify scripts all printed PASS. `npm run check` exit 0. `npm test`: 287 files, 3329 tests
    passed (the first run was stopped by memGuard's 40-process cap with no stray node
    processes, and the one retry passed).
  - Before 127: the latest applied migration was 126, with neither 127 nor 128 recorded. There
    was no `_backfill_lesson_listens`, `lesson_completion` did not read `lesson_listens`, there
    were 0 listen rows, and 4 (learner, lesson) pairs were complete.
  - 127: applied, recorded, and its verify script exited 0. It wrote 7 'backfill' rows, 0
    'played'. Each of the 4 complete pairs had as many rows as its lesson has clips (5, 1, 1, 0).
  - 128: applied and recorded. `lesson_completion` now reads `lesson_listens`, and the backfill
    function is gone. The 4 pairs are still complete with the same best percent and first
    completion time: the snapshots before and after are identical. The verify scripts for 128
    and 126 exited 0. Afterwards: 7 listen rows, 0 played, 4 complete, so nothing seeded remains.
- The privacy policy 1.16 wording was approved by the owner on 2026-12-11.

## Observation (unexplained, not relied on)

In `LessonPlayer.recording.test.tsx`, starting the listens upload alongside
`recordSignedInAttempt` on mount, with each dynamically importing `@/lib/supabase/client`,
left one of the calls without the `vi.mock` of that module. With one import order the lesson
open was lost (2 tests failed). With the other, the listens upload was lost (the new test
failed). Running the listens upload after the attempts upload passes all 11 tests. This looks
like 0101's observation again. The hypothesis is that two dynamic imports of the mocked
module running at the same time race; it is not verified. Production bundling does not
depend on it.

## Consequence (2026-12-12): two PostgREST embeds refused in production

Reported by the owner: an author or an admin could not open a lesson in the Studio editor. The
HAR of the failing request showed the breadcrumb rendered and the page segment threw (digest
2726349548). Two embeds were refused with PGRST201 ("more than one relationship was found"),
both measured on the local stack (PostgREST 14.5, 126 applied):

- `lesson_versions?select=…,profiles(display_name, full_name)` (`listLessonVersions`, the
  editor page and the versions route). PostgREST listed two paths:
  `lesson_versions_created_by_fkey` and a many-to-many through `lesson_listens`. Because both of
  `lesson_listens`' FKs (to `profiles` and to `lesson_versions`) sit inside its primary key,
  PostgREST treats it as a junction table. This one is caused by 126.
- `lesson_listens?select=…,lesson_versions(lesson_id, lessons(…))` (the export's listens read,
  added by PROG-026). `lesson_versions` and `lessons` have been joined both ways since 041
  (`lesson_versions.lesson_id`, `lessons.published_version_id`), so every account export
  answered 500.

Fix, code only: each embed names its FK (`profiles!lesson_versions_created_by_fkey`,
`lessons!lesson_versions_lesson_id_fkey`), and the response shape is unchanged (probed with one
seeded listen row, then deleted). The PK was not changed: a hint is PostgREST's own remedy,
and a surrogate key would be a hosted schema change for no gain. Regression check:
`e2e/studioLessonEditor.spec.ts`. Before the fix, against the local stack, the editor heading
never rendered, the server logged the `lesson_versions`/`profiles` error, and the export
returned 500 with the `lesson_versions`/`lessons` message. After the fix, the spec ran on a
fresh production build in both phone engines: 6 passed.

A sweep listed every table pair with more than one relationship (from `pg_constraint` on the
local stack: 20 pairs, and only `lesson_versions ↔ profiles` is new) and grepped `lib/` and
`app/` (quiz code excluded) for unhinted embeds on them. These two were the only ones.

## Revisit if

- A new table holds FKs to two tables inside its primary key: PostgREST then reads it as a
  junction, and every unhinted embed between those two tables fails (the consequence above).
- A clip moves inside another block (a nested theory container): `_audio_block_ids` reads top
  level only.
- The pending-claims cap is reached in practice (listens being dropped).
