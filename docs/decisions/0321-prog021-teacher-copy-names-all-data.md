# 0321 — PROG-021: the /my teacher copy names written answers and the notebook

Date: 2026-12-15. Card: PROG-021 (#340). Follows docs/decisions/0244 ("checked, still true, incomplete").

## Context

PROG-020 added two bullets to the link statement (`lib/teacherLinks.ts`): the written answers sent
for the teacher's lessons and the notebook entries copied from them. 0244 found three strings still
true but naming only "answers and scores": `teachersLead` and `leaveConfirm`
(`app/(english)/my/myCopy.ts`) and the statement's own `leave` line. privacy-policy.md section 5
(lines 308 and 311 at this commit) lists all four kinds:

> the teacher can no longer see your answers, written answers, scores or notebook entries

## Decision

1. All three strings list the policy's four kinds in its order and words, EN and RU:
   "your answers, written answers, scores and/or notebook entries" / «ваши ответы, письменные
   ответы, результаты и записи из блокнота». The policy is not changed.
2. `teachersLead` is the one string that says what the teacher sees, so it also says the learner's
   own notes are never shown ("but never the notes you write yourself" / «но не ваши собственные
   заметки», the statement's own words), and gives the scope in short: "from their courses and the
   homework they assign you" (policy 308's "lessons in courses they edit and lessons and courses they
   assigned you as homework"). The full scope stays in the statement on /join and /invite.
   `leaveConfirm` and `leave` say what stops, so they name no exclusion.
3. The guard is `app/(english)/my/myCopy.test.ts` (the editor project, since `myCopy` lives under
   `app/`): every `sees` bullet is classified as a data bullet, with the words that identify it and
   the words the copy must carry, or as not data (the conversation; groups and homework). The test
   fails when a bullet is unclassified, so a new bullet forces the question "is this data the teacher
   reads, and does the copy name it?". Against the old copy it failed 10 of 12 tests (positive
   control); against the new one, 12 of 12 pass.

## Revisit when

- A bullet is added to the link statement (the test fails until it is classified).
- privacy-policy.md section 5 changes its list of what a teacher sees.
- The owner wants no scope phrase in `teachersLead`.

## Noted, not changed

The policy (line 311) says a learner leaves "in My courses › Your teachers"; the statement says
"in My learning", the pill's current EN label. A policy edit, outside this card.
