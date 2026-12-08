# 0298 — PLAY-025: a returning learner's answers come back, and "Retake lesson" starts again

Status: decided by the owner on the plan comment (#381, 2026-12-08: "Go with your recommendations
on all three"); the rest decided in the work. Issue #381.

## Context

Partner's notes doc, point 5: "I finished the lesson, went back, and the exercises were reset. They
should be kept, with a Retake lesson button for anyone who wants to start again."

0088 chose option A (show the best score, keep the exercises empty) over option B (restore the
answers), and 0210 Decision 4 kept the inputs empty. This revises both: option B is taken. The
answers were already stored: the browser's attempt store keeps each attempt's `response` (PROG-005,
`lib/lessonPlayer/attemptStore.ts`), and so does `lesson_attempts.response` (migration 074), which
the learner can read through 048's owner-read policy and table-level `GRANT SELECT`. No schema change.

## Decisions

1. **Which answer: the latest attempt per exercise** (owner, Q1). The page looks as the learner left
   it. The score shown stays the best (docs/handoff.md, "Display the best score, always"), so on the
   rare page where a later answer was worse, the marks show the later answer while the strip, the
   card and the "Your best" note show the best. The alternative, the best attempt, was declined: it
   can show an answer the learner did not leave there.
   - Signed in: the learner's own `lesson_attempts` rows for the played version (`id`, `created_at`
     and `response` now read beside the score, `lib/courseAttempts.ts`), joined with the local store
     at page load. Signed out: the local store. Same rule for both.
   - Only the latest attempt is tried. If it has no response (stored before PROG-005, or a row
     carried from another version by 0228, which has none) or cannot be read, the exercise stays
     empty with 0210's "Answered before" mark: an older answer is never shown in its place.
   - Another version's attempts are never restored (0210 Decision 3). 0228's carried rows are
     counted, not restored.

2. **What a restored exercise shows: the checked state**, exactly as after Check: the marks, the
   "Correct: …" notes and "Why?". Its controls are disabled; there is no per-exercise "Try again"
   (that would be its own card). The result is re-scored from the stored response by the item type's
   own scorer, not read from the stored figure. A response the scorer rejects, or that the type's
   restore function cannot turn into renderer state, leaves that exercise empty; the lesson renders
   either way.

3. **Restore functions, one per item type** (`lib/lessonPlayer/restore/<type>.ts`): stored response →
   the renderer's own state (selected ids; row → True/False; the sequence; left → right for pairs and
   sort; gap → typed text; gap → chip id for drag). A drag response stores the chip's TEXT, so each
   answer is matched back to a free chip with that text, each gap's own chip first. `restore/index.ts`
   picks the latest attempt, validates and re-scores. Tested with responses made by each renderer's
   own builder (`restore/index.test.ts`).

4. **The renderers take an optional `restored` and start from it.** The renderer is keyed on the
   restored attempt, so when the local store (read after hydration) picks a different attempt, it
   remounts from the new state. A signed-in learner's server answers are in the server HTML; a
   signed-out learner's appear just after hydration (the same moment 0210's marks did).

5. **"Retake lesson"** (owner, Q2) sits in two places:
   - the completed lesson's card, an outlined button (`OUTLINE_CTA_CLASS`, `RotateCcw`) under the
     yellow card (or the course-complete card);
   - the "Your best" note at the top, as a text button in the note's colour, shown while the page
     has any answer on it, so a learner back half-way can start over too.

   It clears this page's answers and the restored ones, re-keys the exercise cards (a fresh shuffle
   seed), scrolls to the top and focuses the lesson title. The strip and card then count this
   visit only (0/N, "N exercises left"); the best stays in the note. Nothing stored is deleted, so
   the course page, /my and the best never go down. Voice and writing tasks are not re-keyed and
   keep their state.

6. **A reload in the middle of a retake stays clean in that browser** (owner, Q2): `markRetake`
   (`lib/lessonPlayer/retakeMarker.ts`) stores the time per lesson version under
   `alliengll.retake.v1`; the player counts (0210) and restores only attempts made since. Another
   device has no marker and restores the latest answers. Server rows are timed by the database's
   clock and the marker by the browser's: a browser clock running ahead of the server can hide a
   retaken answer on reload. Accepted.

7. **The "Your best" note is for signed-out learners too** (owner, Q3), revising 0088 Decision 2: it
   is where a returning learner retakes. Its figure for a signed-out learner is the local best. With
   answers on the page its text reads "Your last answers are below. Retake the lesson to try to beat
   it: your best score is kept."; otherwise 0088's sentence.

8. **The answer review on the completed card includes the restored answers**, revising 0210
   Decision 5 for the review only: otherwise a returning learner sees it empty. The
   `lesson_complete` funnel event stays on this visit's answers, so a return is not a completion.

## Measured

Local stack, 2026-12-08. A new seeded lesson, `play-006-smoke/restore-lesson`, has one exercise of
each type and input (selection, selection_grid, ordering, matching pairs, matching sort, slots typed,
slots drag), for the e2e.

- `npm run e2e -- e2e/lessonRestore.spec.ts`: 6 passed (2 setup + 4). In WebKit (iPhone 13) and
  Chromium (Pixel 7) at 360, signed out and signed in (prog002-learner): answer all 7, go to the
  course page, come back: 0 Check buttons, 0 "Answered before", the typed text and the drag word
  back, the selection radio checked and disabled, "7/7". Retake: 7 Check buttons, "0/7", "Your best"
  still shown; reload: 7 Check buttons. `scrollWidth/innerWidth` 360/360 returned, after Retake and
  reloaded, in all four runs. The signed-in Chromium run followed the WebKit one on the same account
  and opened on its answers (another browser, no marker), then retook.
- `npm run viewport360` (dev server on the local stack): the lesson 360/360 signed out (fresh) and
  signed in (restored, `--expect="Retake lesson"`); `--width=1280` signed in 1280/1280.
- `npm run budget:local`, HEAD (57c755c) vs this change, same build path: true-or-false 272,204 →
  273,745 B (limit 274,432); applied-practice 300,908 → 302,502 B (limit 303,104). Every other route
  identical. The restore code is in the player's chunk, not the renderers' lazy ones, because the
  player needs each restored result to count it; that headroom is now 687 B and 602 B.
- Unit: `lib/lessonPlayer/restore/index.test.ts` 14, `retakeMarker.test.ts` 3. Component:
  `LessonPlayer.restore.test.tsx` 5 (latest over best, unreadable → empty and marked, another
  version, the server's answer signed in, Retake then reload).

Not measured: a real phone, dark mode, Safari's own controls, a browser clock out of step with the
server's.

## What would make us revisit

- Learners wanting to retry one exercise without retaking the lesson: a per-exercise "Try again".
- A complaint that a retake "came back" on another device: then the marker belongs on the server
  (a migration).
- The lesson budgets: 687 B and 602 B of headroom left.
