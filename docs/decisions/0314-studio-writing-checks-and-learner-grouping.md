# 0314 — Learners grouped by person; AI writing checks in Studio Reviews

Status: decided 2026-12-14. The owner asked for both in one ad-hoc session ("AI feedback for
written tasks doesn't have its own tab in Reviews"; "Learners page is too long, let's group by
students"), and answered two questions while planning: course editors read the checks, and
Reviews gets four tabs. No board card.

## Context

- `/studio/learners` drew one card per row of `learner_roster()` (075), and a row is one
  (course, learner, enrolment) (0116). A learner in three courses, or in two runs of one course,
  repeated their name, contact and "Came from" on every card, so the page grew with every course.
- Reviews' "AI feedback" tab (`/studio/voice`, 0190) lists voice analyses only. AI writing
  checks (`writing_checks`, migration 129, 0313) have no Studio reader: the table's only policy is
  "owner read", and privacy policy 1.17 section 5 tells the learner "Only you see the text you
  checked and its feedback: not the course author and not a teacher". 0313 Decision 6 named a
  Studio view as "a follow-up card with its own privacy line".

## Decisions

1. **Learners: one card per person** (owner). The header carries what belongs to the person once:
   the label (the first invite name across their rows, else the email or Telegram username), the
   Linked pill, the email and the distinct invite contacts, "Came from" (one `signup_acquisitions`
   row per learner, so one value; `075_lesson_completion.sql` joins it by `user_id` only) and the
   latest "Last active" across their rows. Under it, one compact line per roster row: course · run
   (or "Not in a run"), the tier and Revoked pills, then "Opened N of M · Completed N of M ·
   Recordings N sent, N answered" (recordings only on an enrolment row, as before).
   - The grouping is `groupRosterByLearner` in `lib/learners/roster.ts`; every number is still
     SQL's. No field is added, so the privacy policy's "Course authors" list is unchanged.
   - Order: `learner_roster()` sorts by last activity, newest first; a learner sits where their
     first (most recent) row was, and their lines keep the SQL order.
   - Filters narrow the lines, not the people's headers: grouping runs after `scopeRoster`, so a
     Course or Run filter shows each matching person with only the matching lines.
   - Rejected: a table (360px, 0116); collapsing the course lines behind a disclosure (one more tap
     for the common case of one or two courses).
2. **Who reads a check: the course's editors** (owner), the voice rule (096 "voice_analyses:
   editor read", 0190): `can_edit_course(course_id, auth.uid())`, so admins too. A linked teacher
   who does not edit the course reads nothing, even for lessons they assigned.
   - Rejected: editors and linked teachers (the written-answers rule, 0225); a wider change to
     the policy text, and nothing asked for it.
3. **Only checks made after the change, and only finished ones.** Migration 130's policy
   ("writing_checks: editor read") admits a row when `status = 'done'` and `created_at >=
   _writing_checks_author_cutoff()`. The cutoff is the moment 130 is first applied, written as a
   literal into the function by a `DO` block; a re-apply keeps it (measured on the local stack,
   2026-12-14: `2026-12-14 14:46:47.405615+00` before and after the second apply). Reason: a
   learner who checked a text under privacy policy 1.17 was told "Only you see the text you
   checked and its feedback: not the course author and not a teacher"; a policy change cannot
   reach back over text given under that promise. A pending or failed check gives an author
   nothing to read.
   - The name starts with `_` (the private-helper convention of `_lesson_access_at`) so that
     129's verify cell "functions authenticated may execute" (pattern `^(writing_check|…)`),
     which guards the pipeline functions, still holds: under the first name,
     `writing_checks_author_visible_from`, that cell FAILED, and the rename made it PASS.
   - Rejected: no cutoff (breaks the 1.17 promise for every earlier check); a cutoff typed as a
     date in the file (it would have to be guessed before the policy's publish date).
4. **Read only.** Editors get no write path: no hide, no change, no delete. The column grant of
   129 is unchanged, so an editor never reads `usage`, `failure` or `lease_until`. A "Hide this
   check" control like voice's (0190) is a proposed card, not this work.
5. **Order of release.** Privacy policy 1.18 (drafted with this work, pending the owner's review)
   must be published before 130 is applied to hosted; the code can be pushed with the hosted apply.
   Until 130 is on hosted the new tab's read returns only the caller's own checks on courses they
   edit (the owner policy), which is harmless.

## Revisit when

- A linked teacher needs the check beside a sent answer (the written-answers rule).
- An author asks to hide a wrong check from the learner.
- The roster grows past what one unpaged page holds (paging, or collapsing course lines).
