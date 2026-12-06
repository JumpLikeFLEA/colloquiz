# 0291 — selectionSave "a drag still completes" flake: select outside the lazy renderer (OPS-051)

## Context
`e2e/selectionSave.spec.ts` "applied-practice: a drag still completes after the chip has shown and hidden"
failed intermittently in webkit-iphone only (the chip never appeared within 5 s).

## Evidence
- Reproduced first, before any change: `--repeat-each=20`, webkit-iphone and chromium-pixel:
  5 failed in webkit-iphone, 0 in chromium-pixel (77 passed including setup).
- A trace of a failing run: the test's selection ran after `networkidle`, and three more
  `_next/static/chunks` were requested after it (trace network log, repeat15).
- Instrumented runs (a temporary init script logging Selection calls and a MutationObserver, not committed):
  in a failing run the test set the selection at 744-745 ms (`removeAllRanges`, `addRange`),
  `selectionchange` reported "Put these four" at 764 ms, then at 835 ms the practice card
  `DIV.rounded-2xl border border-border bg-card` holding that prompt was removed from the DOM.
  No script called a Selection method in between. A selection inside a removed node collapses.
- Hydration alone was ruled out: waiting for the strip button's React fiber before selecting
  left 8 of 20 failing.
- Cause: the exercise renderers are `next/dynamic` (`app/components/lesson-player/practice/index.tsx`);
  the card is replaced after the chunk arrives, which can land after `networkidle` and after the test's selection.
  The chip is correct: it saw the collapsed selection.

## Decision
Test fix, no timeout, retry or skip: the test selects the first word of the lesson's `h1`
(outside the lazy renderers) instead of the exercise prompt. The test's subject (a drag still
completes after the chip showed and hid) is unchanged.

## After
`--repeat-each=40`, webkit-iphone and chromium-pixel: 0 failed (162 passed incl. setup).
Full `npm run e2e`: 0 failed, 2 skipped, 104 passed.
One run of 40 (both engines) during the work printed 1 failed with the heading variant, engine not recorded;
three instrumented webkit runs of 20 and the 80 clean runs above printed 0.
That single failure is unexplained: not shown to be this cause.

## Revisit if
The failure returns after this change; or a real learner losing a selection when a lesson's renderer
swaps in is wanted as an app card (not measured here).
