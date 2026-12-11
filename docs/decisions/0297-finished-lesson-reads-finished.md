# 0297 — A finished lesson reads as finished: theory chapters and the strip's count

Revised by 0310: Decision 1 is extended; a chapter's clips count toward done.

PLAY-024 (#380), from the partner's notes doc, point 4. Revises docs/decisions/0270 (a theory-only
chapter's state) and 0079 D5 (the strip's count after the last answer). Lesson completion itself
(0143) does not change.

## Context

Two reports with screenshots:

1. "I did the whole lesson, but the parts with no exercises are not counted": the contents panel read
   "In this lesson 14/14" while every chapter with no exercise kept an empty circle. A chapter was
   drawn done only when `ch.total > 0 && ch.answered === ch.total`
   (`app/components/lesson-player/LessonContents.tsx`, before this change), and 0270 said not to draw
   a theory-only chapter as done without data that it was read.
2. "10 percent, but the bar is full": once every exercise was answered, the strip swapped
   "answered/total" for the lesson score beside a full bar
   (`LessonProgressStrip.tsx`, before this change), so a score read as progress.

Reproduced on the local stack (`scripts/theory-chapter-done-local-run.ts`, a scratch course with
chapters "Before we start" (theory), "Practice" (one exercise), "What can you do now?" (theory),
removed after), old code: after the answer the strip read "100%" and "What can you do now?" stayed
`todo`, at 360 and 1280.

## The 10%

Not settled here. The displayed figure is `higherPercent(lessonBest.percent, previousBest)` over
`withEarlierAnswers` (LessonPlayer.tsx), and both can only raise the score: the merge keeps each
block's best attempt (`lib/lessonPlayer/answeredBefore.test.ts`, "never lowers a block's score: a
worse answer now keeps the earlier best") and `higherPercent` returns the larger figure
(`lib/lessonPlayer/previousBest.test.ts`). So 10% is either the real Σearned / Σpossible of the
partner's answers, or a per-item scoring fault. Which one needs her stored attempts on the hosted
project (a read the owner has to allow, CLAUDE.md "Stop and ask") or her answers; neither is in the
repo (the notes doc is a private Google Doc). Open; see the card.

## Options for a theory-only chapter's "done"

A. The learner scrolled past the chapter's end, stored per lesson version like
   `alliengll.opens.v1`. The truest signal of the three, but it needs an observer and a store in the
   lesson's first load, which is 2 KB under its budget (true-or-false 272,210 B of 274,432), and a
   scroll past is not a read either.
B. A voice or writing task in the chapter was sent. Covers only chapters that have one; the
   reported chapters ("Before we start", "Shadowing", "What can you do now?") mostly do not, and an
   anonymous visitor cannot send at all.
C. The whole lesson is complete (0143: every exercise answered). No new data, no new code in the
   first load (the sidebar is its own lazy chunk), and it is exactly the reported case.

## Decision

1. **C.** A chapter with exercises is done when they are all answered, as before. A chapter with
   none is done once the lesson is complete; its circle is the done circle and its screen-reader
   label is "Done". Mid-lesson it stays the empty ring: there is still no data it was read (0270's
   reason stands for that case). A lesson with no exercises is never `complete` in the player
   (`total > 0`), so its chapters keep the empty ring, as before.
2. **The strip keeps "answered/total" after the last answer.** The bar is progress, and the figure
   beside it is now always progress. The score is shown, labelled, where it already was: the
   completion card's "Your score" (0079 D7), or "This lesson: X%" on the course-complete card
   (0209). No score in the strip: at 360px the strip already holds the back link, the contents
   door, the bar, the count and the notebook button.

## Measured

`scripts/theory-chapter-done-local-run.ts` (local stack, `next build` + `start`, Edge, anonymous),
old code then new:

- `npm run viewport360` on the fresh lesson: 360/360 and 1280/1280, both runs.
- Fresh: strip "0/1"; Practice `todo`, What can you do now? `todo`; 360/360, 1280/1280.
- Finished, old: strip "100%", What can you do now? `todo`.
- Finished, new: strip "1/1", What can you do now? `done` (label "Done"), Practice `done`;
  360/360 and 1280/1280; the card reads "Lesson complete · Your score 100% · 1 of 1".
- "Before we start" is the current chapter (the violet pill) in every state; the current circle
  wins over done, as for any chapter (0270).
- Cleanup: 0 courses, lessons and versions left.

`npm run budget:local` (Supabase `http://127.0.0.1:54321`), before / after: true-or-false 272,210 /
272,204 B of 274,432; applied-practice 300,914 / 300,908 of 303,104; every other route identical.

Tests: `LessonStrip.contents.test.tsx`, two new cases, both failing on the old code ("Wrap up" vs
"DoneWrap up"; "100%" vs "1/1").

## Revisit if

- Learners read a done theory chapter as a claim we can't back (then A, with a byte figure).
- The partner asks for the score in the strip again: then label it ("Score 80%"), never bare.
- The 10% turns out to be a scoring fault (a new card, with its cause cited).
