# 0302 — AI feedback: a visual refresh from the partner's mockups (VOICE-023)

## Context

The partner's notes doc, point 7, gives four mockups: (1) a first recording, (2) the end of the
free first lesson, (3) a short answer that does not finish the task, (4) the course's final
recording. The card asks for today's feedback (VOICE-014, 0189) made more visual from the same
stored analysis: no new data, model output or provider. VOICE-020 (comparing more recordings
with the first) and VOICE-021 (an EN/RU switch) are out of scope (owner, 2026-12-08).

## Owner's calls (2026-12-08, asked in the session)

1. **Count tiles get a fixed colour per tile.** Strong phrases is green, To fix amber, Lesson
   phrases violet, Hesitations neutral. The colour says what is counted and never changes with the
   number; the comparison stays "was N", with no "fewer / more". This revises 0189 Decision 5's
   "no colour judges them" only that far.
2. **Mockup 3 restyles `taskFit: "partly"` only.** The off-task card keeps 0262 Decision 1: no
   praise, counts or marks.
3. **The notebook line is "Open notebook ›"**, as in the mockups. This replaces 0295 Decision 1.

## What each mockup element restyles

| Mockup element | Section and stored field |
|---|---|
| Headline with an icon | `summary` under a fixed line chosen from `kind`, `taskFit`, `goal`, `goalReached.status` |
| Filled "course complete" panel | the same headline block when `kind` is `final` |
| Strong phrases tile | `highlights` without hesitations |
| To fix / Mistakes tile | `errors` |
| Lesson phrases tile with a bar | `counts.expressionsUsed` of `counts.expressionsListed` |
| "One thing to fix": struck quote, correction with the changed words marked | `errors[mainError]`; the marked words are the difference between `quote` and `correction` |
| "See N more" | the other `errors` |
| "What you said", green and yellow marks, grey fillers | the marked transcript |
| Ticked, "almost" and dashed phrase chips | `expressionsUsed` (`exact`) and the task's unused `listenFor` |
| "Your goal for next time" | `goal` |
| "Your goal from the first recording" with a status pill | `goalReached` |
| "Then and now", "Day 1 → Today" | `thenNow` |
| "Next step", "Your next challenge" | `nextStep` |
| "Compare with Day 1" | the first take's feedback disclosure |
| "Open notebook ›" | the notebook link (PROG-015) |

## Left out: no stored field behind it (not built, not carded)

Playback buttons on corrections and quotes; the task-step checklist and "1 of 3 steps"; the "1 of
2 done" goal checklist; "recording stops here"; "Try adding these"; per-word explanations; the
model-written headline ("Your message is clear", "You can talk about the past now!"); the "Past
verbs" and "You ask a question back" rows; "What you can do now"; "Try it now", "Practise now" and
"Record again" buttons; "3 sentences, about 30 seconds"; situation labels inside the transcript;
the day and lesson name in the header; the EN/RU switch (VOICE-021).

## Decided unattended

- **Headline lines.** First take with a goal: "Good start!"; without one (a weekly task or an
  exercise): "Nice work!"; `partly`: "Good start! Now finish the task". Interim: "Big step up!"
  when the first goal was reached, "You're getting there!" when partly, otherwise "Your progress so
  far". Final: "Your final recording", not "Course complete": a self-paced learner can record it
  before finishing the other lessons. All pending the partner's review.
- **The Hesitations tile stays**, though the mockups drop it: removing it would remove a figure.
- **A "close" expression keeps its quote** under the chips: the chip alone would hide what was
  said.
- **The order follows the mockups.** A first take: fix, what you said, lesson phrases. A compared
  take: goal from the first recording, then and now, fix, lesson phrases, what you said.

## Revisit if

The partner wants an element from the left-out list (it needs new model output: a new card), or
learners read a tile's colour as a grade.
