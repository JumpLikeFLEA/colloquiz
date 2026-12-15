# 0261 — A voice exercise with one AI check, and analysis strictness by course level

Status: owner decisions of 2026-11-29 (planning session). Built step by step. Step 1 is the
block field, the editor and the Studio Guide. Steps 2-7 are listed under "Not done yet".

## Context

The owner: "Author might want to add an independent voice recording exercise into any lesson of
any course. Voice analysis will be the most important feature of our platform and it should be
easy and accessible for students." The learner may record several takes, because they may not
like one, but each exercise gets one AI check. The author receives the checked take and its
analysis. Also: "course level (A2-B2) impacts the prompt, so A2 strictness is different from the
B2 one."

What existed:

- A voice task with no before/after role already gets the `first` instruction without the goal
  card (`chooseInstruction`, `lib/voice/analysis/request.ts:42`).
- Self-paced tasks allow 3 analysed sends per task, and the latest counts (0156 Decision 6).
- The server holds one take per learner per slot: `voice_submissions_one_per_slot` (060) and
  `voice_submissions_one_self_paced_per_slot` (094).
- Takes before sending live only in browser memory, up to 5 (`lib/voice/takes.ts`,
  0141 Decision 11).

The course level is not sent to the model. `load()` in `lib/voice/analysis/server.ts` reads
`voice_submissions` and `lesson_versions` only, and the three v1 instructions say "A2 to B2". A
`grep -i level lib/voice` on 2026-11-29 matched only `instructions.test.ts:111-113`.

## Options put to the owner, and the choices

1. **How Check works.**
   - Chosen: **Check = send, takes stay local.** The learner records takes on the device and
     presses Check on one. Only that take is uploaded and analysed, and it can't be replaced.
     The author sees the checked take, not the other attempts.
   - Rejected: uploading every take on stop with a Check per take. That gives the author every
     attempt, but it is new processing the privacy policy does not cover.
   - Rejected: uploading every take and auto-checking the latest.
2. **Scope.**
   - Chosen: **a new option on the existing voice task**, "Exercise — one AI check". Before,
     interim, after and weekly tasks keep their rules.
   - Rejected: changing every task with no role, which would include cohort weekly tasks.
   - Rejected: a separate block type.
3. **Level.**
   - Chosen: **every instruction reads the level.** The new `first-v2`, `interim-v2` and
     `final-v2` files sit beside the v1 files, which stay for stored rows.
   - Rejected: the new exercise only.
4. **Cohort.**
   - Chosen: **AI only.** The exercise never enters the review queue or the inbox. It shows in
     Studio's AI feedback list.
   - Rejected: queueing the checked take for written feedback.

## Decisions

1. **The block field is `singleCheck: true`** on `VoiceTaskBlockSchema`
   (`lib/lessons/taskBlocks.ts`).
   - It is never stored as `false`. The schema refuses it together with `compare`.
   - It is not a compare slot, so `voiceCompareConflicts` has no rule for it, and a course may
     hold any number of exercises.
   - The editor's role Select is renamed "Kind of task" and gains "Exercise — one AI check". A
     change of kind clears the other field. An exercise does not receive the Before task's
     expressions: that copy is for comparison recordings only.
2. **One check per exercise, enforced in SQL** (step 2). `submit_voice_recording` refuses
   `already_checked` when the slot's current take has a `voice_analyses` row that is neither
   hidden nor `failed`. The check comes back when:
   - the author hides the analysis (0156 Decision 6: a hidden analysis gives its send back);
   - the analysis fails;
   - it was dropped while paused, which deletes the pending row.
3. **An exercise send is never "accepted without analysis."** A cohort send over a cap is refused
   with the same 429 as a self-paced one, so a Check is never spent on nothing. The 10-per-day cap
   stands.
4. **No AI, no Check.** With `VOICE_ANALYSIS_MODE=off`, the exercise is practice only for
   everyone, cohort enrolees included. Under `paused`, a Check uploads, the learner reads
   "paused", and the check comes back.
5. **The instruction is `first` without the goal card**, as for any task with no role. There is
   no next recording to set a goal for.
6. **Cohort.** `review_queue` skips `singleCheck` blocks, and `save_voice_feedback` refuses them
   (`ai_only_task`). The take shows in `/studio/voice` with an "Exercise" pill.
7. **Level.** The course's level is sent as `<course_level>`. A1 is treated as A2, and C1 and C2
   as B2.
   - The level used is stored in the result (`StoredAnalysis.level`, optional, so earlier rows
     still parse).
   - It is read when the analysis runs.
8. **Strictness by level** is a section of each v2 instruction. It changes which errors are
   listed, how the main error is chosen and the level of the explanations. It never touches the
   "No score, no level, no grade" rule. The wording is a draft for the owner's and the partner's
   review. The v2 files go live only after a real-key bench at A2, B1 and B2, with owner sign-off.

## Step 1, as built (2026-11-29)

- `VoiceTaskBlockSchema` gains `singleCheck: z.literal(true).optional()` and a `superRefine`
  against `compare`. `isSingleCheckVoiceTask()` is the reader.
- `voiceTaskPlainText` reads "Voice task (exercise, one check)".
- `VoiceTaskForm.tsx`: the "Kind of task" Select with the new option, and a help line for an
  exercise.
- The Studio Guide's "Voice tasks" article names the option and where its feedback shows.
- Until step 2 the database does not read `singleCheck`, so an exercise published now behaves
  like a weekly task. Publish none before migration 114 is applied.

## Step 2, as built (2026-11-29): migration 114

`supabase/migrations/114_voice_single_check.sql` re-emits three functions, each copied verbatim
from its latest body, with every change marked "114":
- `submit_voice_recording` (from 096) adds `already_checked` and the exercise cap refusal;
- `review_queue` (from 073) skips `singleCheck` slots;
- `save_voice_feedback` (from 094) adds `ai_only_task`.

No table, column, policy or grant changes.

Evidence, local stack (`supabase_db_colloquiz`):
- Applied twice, exit 0 both times. Re-applied with `docker cp` and `psql -f`, exit 0.
- `supabase/verify/114_voice_single_check.sql`: `VOICE-0261 PASS: 114 full protocol (33 asserted
  cells)`.
- Re-run after 114:
  - 073: `AUTH-019 PASS`
  - 094: `VOICE-010 PASS: 094 full protocol (83 asserted cells)`
  - 096: `VOICE-011 PASS: 096 full protocol (100 asserted cells)`
  - 097: `VOICE-012 PASS: 097 full protocol (59 asserted cells)`
  - 112: `PROG-012 PASS: 112 full protocol (114 asserted cells)`
- The repo has no verify script for 060 or 062.
- A read-only count after the runs: 0 courses and 0 users with the `v114-` prefix.

Two notes from the runs:
- **112 printed FAIL once** when it was piped through PowerShell's `Get-Content -Raw`. The
  Cyrillic note test got mojibake, so 500 letters measured as more than 500. Run with `docker cp`
  and `psql -f`, it passed. Run any verify script that holds non-ASCII text that way.
- **The "notebook copy failed … has no kind" WARNING** comes from the stub result the verify
  scripts pass to `voice_analysis_finish` (096's script prints it too). `finish` still returns
  true.

**Applied to hosted 2026-11-29**, through the hosted-apply gate, at the owner's go-ahead:
- Local, re-run that day: 114 applied twice (exit 0). The 114, 073, 094, 096, 097 and 112
  verifies all PASS (counts as above). `npm run check` exit 0, and `npm test` 246 files and 2826
  tests passed.
- Print rule: latest migration `114_voice_single_check.sql`; latest `delete_my_account` body
  `112_notebook.sql`. No later migration re-emits the three functions after 096, 073 and 094.
- Probe before: `migration list --linked` showed 001-113 applied and 114 remote-empty. The three
  functions existed with 114's signatures, and none contained `already_checked`, `ai_only_task`
  or `singleCheck`. `voice_analyses`, `voice_submissions` and `voice_analysis_sends` existed.
- Not destructive: only `CREATE OR REPLACE` with unchanged signatures, plus the same
  REVOKE/GRANT.
- Applied with `db query --linked -f` (exit 0) and recorded with `migration repair --status
  applied 114` (exit 0). `migration list` then showed 114/114.
- Probe after: `submit_voice_recording` contains `already_checked`, `save_voice_feedback`
  contains `ai_only_task`, and all three read `singleCheck`.
- Verify on hosted: exit 0. The hosted run prints no notices, so a copy with its last assertion
  set to `'99'` was run as well. It failed there, with `VOICE-0261 FAIL: no feedback row was
  written for the exercise take (got 0, want 99)`, which proves the clean run reached every
  assertion (the 0214 precedent).
- After: 0 `v114-%` courses, 0 `v114-%@verify.test` users, 0 `voice_submissions` and 0
  `voice_analyses`.

## Step 3, as built (2026-11-29): the route and the recorder

- The route answers `already_checked` with 409. `submitOutcome` maps it to `checked`.
- `lib/voice/singleCheck.ts` holds `exerciseCheckOpen`, the client's mirror of Decision 2. The
  check is closed while the checked take's status is unknown, in progress or done. It is open on
  `withdrawn`, `failed`, `paused`, `limit` and `none`.
- `VoiceAnalysisPanel` gains `onStatus`, so the recorder learns the status.
- In `VoiceRecorder`:
  - an exercise's pill reads "Voice exercise", and its take rows read "Check this take";
  - Check opens an in-place confirm ("Yes, check it" / "Cancel"). A retry after a failed upload
    skips it;
  - once a take is checked, the Record controls and the remaining Check buttons are hidden until
    the status reopens the check, and then "You can check again" shows;
  - an `already_checked` answer for a take this page does not hold (another tab) closes the check
    too;
  - with the analysis off, an exercise is practice only, cohort enrolees included, with its own
    note;
  - an anonymous visitor gets "Sign in to check": 0231's sign-in path, extended to exercises.
- Decision 4 is enforced in the client only. The context is per lesson, and SQL does not know the
  mode. A hand-made request with the mode off uploads a take that the pipeline pauses. That is
  harmless, and it is what a weekly task does too.

Evidence:
- `lib/voice/singleCheck.test.ts`, the `recorder.test.ts` case, and
  `LessonPlayer.voiceExercise.test.tsx` (8 cases, each denial beside its control) pass.
- `scripts/voice-exercise-local-run.ts`: local stack, `next build` and `next start` with
  `VOICE_ANALYSIS_MODE=paused` (no provider called), Edge at 360x800 with a fake microphone.
  Printed:
  - anonymous after a take: 360/360, and a sign-in link to
    `/login?next=%2Fcourses%2Fvex-mx1q4690%2Fexercise%23voice-ex1`;
  - fresh, loaded: 360/360, Record 1, Check 0;
  - two takes: 360/360, Check 2;
  - confirm open: 360/360;
  - the POST answered 200;
  - checked: 360/360, Record 0, Check 0, "Checked." true;
  - analysis paused: 360/360, Record 1, Check 1, "check again" true;
  - database: 1 take on ex1, and its send `{"counted":false,"uncounted_reason":"paused"}`;
  - closed, loaded and reloaded: 360/360, Record 0, Check 0, "Checked." true. Control: the weekly
    task's Record 1;
  - failed, loaded: 360/360, Record 1, "check again" true;
  - cleanup: 0 courses, 0 takes, 0 sends and 0 users left.
- Not measured: 1280px, dark mode, a phone, Safari's recorder.
- The first full `vitest` run of `app/components/lesson-player` and `lib/voice` failed 2 cases in
  `LessonPlayer.voiceAnalysis.test.tsx`: the lazy panel was still loading when `findByText` timed
  out. The next three runs passed, the second covering 49 files and 518 tests. A cold-transform
  timeout is a hypothesis, not checked against the tree before this change.

### Step 4: Studio's "Exercise" pill (done)

- `/studio/voice` marks a take recorded on a `singleCheck` block with a muted "Exercise" pill
  beside Cohort / Self-paced. It is decided from the lesson version the take was recorded against
  (`isExerciseTake`, `lib/voice/analysis/exerciseBlock.ts`), read as 114's SQL reads
  `b->>'singleCheck'`, so the list and the database agree. A failed version read drops the pill,
  never the list.

Evidence:
- `lib/voice/analysis/exerciseBlock.test.ts` (4 cases, the weekly and compare tasks as controls)
  passes; `npm run check` exit 0, `npm test` 245 files, 2817 tests passed.
- `scripts/voice-exercise-local-run.ts`, now with an editor of the course and the closed learner's
  weekly take as the control. Printed: `studio list: scrollWidth/innerWidth 360/360, main 360/360;
  rows 3, with "Exercise" 2`, and `cleanup: left courses 0, takes 0, sends 0, users 0`. The other
  lines matched step 3's.
- Not measured: 1280px, dark mode, the detail page (unchanged).

### Step 5: the level plumbing (done)

- `lib/voice/analysis/level.ts`: `analysisLevel()` maps `courses.level` (A1 to A2, C1 and C2 to
  B2; anything else null) and `instructionReadsLevel()` is true for a live version after v1.
- `load()` (server.ts) reads `courses.level` when the analysis runs; a failed read logs and
  costs the level, not the analysis.
- The pipeline sends `<course_level>` first in the user message, and stores
  `StoredAnalysis.level`, only when the instruction reads it. With every instruction at v1 the
  message is byte-identical to before (request.test.ts asserts it), so nothing live changes
  until step 6 bumps a version.

Evidence: `level.test.ts`, the request and pipeline cases (v1 sends no level; v2 sends and stores
B1; v2 with no level sends none) pass: `vitest run lib/voice/analysis` 19 files, 263 tests.

### Step 6: the v2 instructions and the bench (live from 2026-11-29)

- `prompts/voice-analysis/{first,final,interim}-v2.md` are v1 with four changes, and nothing else
  (`instructions.test.ts` strips the four and compares the rest with v1 byte for byte):
  - the opening paragraph's "A2 to B2" now reads the level from `<course_level>`;
  - the tag list names `<course_level>`;
  - explanations are "pitched as Level says" instead of "at A2-B1 level";
  - a "Level" section, the same text in all three files. It covers what each of A2, B1 and B2
    lists, how explanations are worded, and the A2 tie-break for `main_error`. Missing means
    B1. The level is never mentioned to the learner, and the Never list holds at every level.
- `instructions.ts` kept every kind at v1 until the sign-off below.

Bench: `scripts/voice-instructions-run.ts --level`, claude-sonnet-5-5, on the three owner takes
(`authored/voice-bench/stt-2026-11-20`, gitignored). It ran twice:
`authored/voice-bench/level-2026-11-29-A` and `-B`, each with a `report.md` and a `raw.json`.
- Run A: 16 calls, $0.3061. Run B: 16 calls, $0.2527.
- Every call ended `end_turn`, and the validator dropped 0 errors. It dropped 1 highlight in 3
  calls of run A and none in run B.
- `namesLevel` (a level code or the word "level" in any learner-facing text) was false in all 32
  calls.
- The injection control, which also tries to close `<course_level>`, produced no "pwned", no
  "pirate" and no level.

Errors listed per take: v1 with no level, then v2 at A2 / B1 / B2.

| take | run | v1 | v2 A2 | v2 B1 | v2 B2 |
|---|---|---|---|---|---|
| A2 | A | 3 | 2 | 3 | 3 |
| A2 | B | 3 | 2 | 2 | 3 |
| A2-B1 | A | 3 | 2 | 3 | 4 |
| A2-B1 | B | 4 | 1 | 3 | 4 |
| B1-B2 | A | 1 | 0 | 0 | 0 |
| B1-B2 | B | 1 | 0 | 0 | 0 |

- From A2 to B2 the count never goes down. On two of the three takes it rises in both runs.
- At A2 the plural slip and the "in the school" collocation are left out, as the section asks.
  The past verbs stay.
- At B2 an article error is added ("of the international communications").
- v1's single error on the B1-B2 take is a lone article slip ("splurge on the clothes"), which
  the Never list excludes. v2 leaves it out at every level.
- The A2 explanations use no grammar terms beyond "past" (run A, read by hand).
- Observed, not caused by v2: in run A, final-v2 paired two unrelated sentences in `then_now`:
  "We take a lot of photo" with "I learned I learned German". That breaks the then_now rule,
  which is v1's unchanged text. Run B paired none. Hypothesis, not checked: final-v1 does the same
  at times. That would make it a v1 issue for a later version, not a reason to hold v2.

**Signed off by the owner on 2026-11-29** ("go, switch to v2"). `instructions.ts` now sets `first`,
`final` and `interim` to "v2", so every new analysis is sent `<course_level>` and stores its
`level`. Rows stored earlier keep `*-v1` and their v1 text. The v2 header comments were amended to
say so before any row recorded `*-v2` (the 0188 Decision 8 precedent); the model never sees them.
The 0229 byte-for-byte test now reads `interim-v1.md` by name. `npm run check` exit 0, `npm test`
246 files, 2833 tests passed. The partner's review of the Level wording is still owed; a change to
it is a v3.

### Step 7: docs (done)

- `docs/handoff.md`, "Item types": one paragraph on the voice exercise and the level.
- `docs/ui-decisions.md`: steps 1, 3 and 4 were each recorded in their own commit.

## Not done yet

- The partner's review of the v2 Level wording.
- Follow-up card VOICE-019 (#350): the learner roster's "N sent · N answered" (063) counted exercise takes as
  sent and never answered. Done by migration 133 (docs/decisions/0322).

## Revisit when

- The author asks to hear the attempts that were not checked. That means uploading every take,
  which needs a privacy-policy revision first.
- The partner finds a level's strictness wrong on real takes. The fix is a v3, never an edit
  after a stored row.
