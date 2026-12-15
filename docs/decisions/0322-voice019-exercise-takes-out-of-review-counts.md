# 0322 — VOICE-019: voice-exercise takes leave the teacher-review counts

Date: 2026-12-15. Card: VOICE-019 (#350). Follows docs/decisions/0261 ("Not done yet").

## Context

A voice exercise (a voice task block with `singleCheck: true`, 0261) gets AI feedback only:
`review_queue` skips it and `save_voice_feedback` refuses it with `ai_only_task` (migration 114).
The Studio learner readers still treated its take like a weekly take.

Reproduced on the local stack before the change (scratch fixture: a cohort enrolee with one weekly
take, no feedback, and one checked exercise take, same lesson version):

- `learner_roster()` printed `voices_sent 2, voices_answered 0`;
- `learner_recordings()` returned both takes with no feedback, and the learner page's
  `feedbackStatus()` (then in `RecordingItem.tsx`) reads "no feedback" as **Waiting**. The card's
  hypothesis about the learner page was therefore true.

Found while reading the bodies: `learner_lessons()` (075) has the same per-lesson
`voices_sent / voices_answered`, shown on the learner page as "Recordings: N sent · N answered".

## Decision

1. **Migration 133** re-emits three readers from their latest bodies (075, 075, 064). The rule is
   114's, read from the version the take was recorded against (`voice_submissions.lesson_version_id`),
   never from the lesson's current published version, so a later edit cannot move a take in or out.
   It lives in one internal helper, `_voice_take_is_exercise(version, block)`, executable by no app
   role.
2. **`learner_roster`**: `voices_sent` and `voices_answered` leave exercise takes out. The take still
   makes its author a learner, opens its lesson and dates last activity: it is activity, just not a
   review slot.
3. **`learner_lessons`**: the same rule for its per-lesson counts. Not named by the card, but it is
   the same gap on the same page, and leaving it would make the page's lesson card disagree with the
   roster. Decided unattended.
4. **`learner_recordings`** gains one column, `single_check`. A new return column cannot be added by
   `CREATE OR REPLACE`, so the function is dropped and created in the migration's transaction and its
   REVOKE/GRANT restated; rows are unchanged. The app reads a missing column as `false`, so the page
   works before and after the migration is applied.
5. **The learner page** shows an exercise take with a muted "AI feedback" pill
   (`bg-muted text-muted-foreground`, an existing pill class) in place of Waiting, and the line "A
   voice exercise: the learner gets AI feedback only, never written feedback. You see it under
   Reviews › AI · voice." (the lesson editor's wording, `VoiceTaskForm.tsx`). No link to
   `/studio/voice/[id]`: that page 404s when the analysis is hidden or failed, which a learner-page
   row cannot know. The status is `recordingStatus()` in `lib/learners/detail.ts`, tested.

Unchanged: self-paced takes have no enrolment and are not in the roster's counts (they are in
`learner_lessons`' counts, see below); `review_queue` and `save_voice_feedback` (114).

## Not done

- `learner_lessons` counts self-paced weekly takes (no enrolment) as "sent" too, and they can never
  be answered either (`self_paced_take`, 094). Pre-existing, outside this card; proposed as a new
  card.

## Revisit when

- An exercise take gains a human answer (it would rejoin the counts).
- The learner page shows the AI analysis itself; then the pill could link to it.
