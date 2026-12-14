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
