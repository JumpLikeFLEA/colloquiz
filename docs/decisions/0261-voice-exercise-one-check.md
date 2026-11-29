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

Not applied to hosted. That goes through the hosted-apply gate, with the owner's go-ahead.

## Not done yet

- Step 2: apply migration 114 to hosted, through the gate.
- Step 3: the route and the recorder ("Check this take", the in-place confirm, "Check again",
  "Sign in to check").
- Step 4: the Studio list's "Exercise" pill.
- Step 5: the level plumbing.
- Step 6: the v2 instructions, and the bench with sign-off.
- Step 7: `docs/handoff.md` and `docs/ui-decisions.md`.
- Follow-up card: the learner roster's "N sent · N answered" (063) will count exercise takes as
  sent and never answered.

## Revisit when

- The author asks to hear the attempts that were not checked. That means uploading every take,
  which needs a privacy-policy revision first.
- The partner finds a level's strictness wrong on real takes. The fix is a v3, never an edit
  after a stored row.
