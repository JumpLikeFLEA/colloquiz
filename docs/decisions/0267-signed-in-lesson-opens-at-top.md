# 0267 — A signed-in learner's next lesson opens at the top

Ad hoc (owner, 2026-11-29), right after 0266. Not a board card.

## Context

After 0266 the owner reported that a lesson opened from another lesson still starts partway down
the page. Claude checked this against the owner's dev server (localhost:3000, hosted data, signed
out, headless Chromium). Every signed-out path landed at scrollY 0: the rail at 1440px, the rail
after a chapter hash, "Next lesson" and the phone sheet at 390px. So the bug is in the signed-in
tree.

Cause, read from `node_modules/next/dist/client/components/layout-router.js`
(`InnerScrollAndFocusHandlerOld`, `shouldSkipElement`):

- On navigation, Next scrolls to the first DOM element of the new segment.
- It skips an element whose rect is all zero.
- When the skipped element has no next sibling, it returns without scrolling.

The signed-in lesson's first element is `LessonScope`, a `display: contents` wrapper (PROG-023,
0254, commit 7ecedc3). A `display: contents` element has no box. The scope's children all portal to
`<body>`, so nothing comes after it, and the page stayed where it was. The bug dates from 7ecedc3,
not from 0265. The sidebar made lesson-to-lesson navigation common.

## Decision

`LessonScope` is a real box, `flex flex-1 flex-col`, with the same selection-scope attribute. It
passes `flex-1` on to LessonFrame, which was the only reason for `contents`. The signed-out tree is
unchanged.

## Evidence

- `e2e/lessonScroll.spec.ts` (new, `npm run e2e`, local stack `http://127.0.0.1:54321`). It goes
  from `/courses/future-imperfect/true-or-false` scrolled to the bottom, through the phone sheet,
  to `applied-practice`. Before the fix: signed out 1777 -> 0 (WebKit) and 1602 -> 0 (Chromium),
  signed in 1777 -> 1777 and 1602 -> 1602 (2 failed, 4 passed). After the fix, signed in lands at
  0 in both engines.
- The same run with `selectionSave.spec.ts` and `lessonNotebook.spec.ts`: 62 passed. These cover
  the save chip, which reads this scope.
- `npm run budget:local`: true-or-false 273,437 -> 273,438 B of 268 KB, applied-practice
  302,050 -> 302,051 B of 296 KB. `/runs/c0050000-…f1a1` is over its budget, as it was before.

## Not measured

- The rail at `xl` signed in. It uses the same page tree and the same Next handler.
- "Next lesson" signed in.
- A real phone.

## Revisit if

- Next replaces this handler (`experimental.appNewScrollHandler`) with one that treats a
  `display: contents` first child differently.
