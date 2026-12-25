# 0367 — Keep Talking: the small fixes left open by run 1

Date: 2026-12-25. Card PROG-031 (#459), after #458 (0366). No database change, no migration, no
new dependency.

## Context

Run 1's reviews left three notes and the owner added a fourth: tapped panel buttons "stay grey
from the hover style and look disabled"; a take that fails to play has no message; the locked
page's intro describes controls that are not on it; `getBonusWords` truncates past 1,000 words
without saying so.

## Decisions

1. **No class change for the hover note; it did not reproduce.** The card's proposed fix,
   `[@media(hover:hover)]:hover:bg-muted`, is what Tailwind v4 already emits for `hover:`:
   `node_modules/tailwindcss/dist/lib.js` defines the variant as `&:hover` inside
   `@media (hover: hover)`, and the built stylesheet (`.next/static/chunks/*.css` of this card's build)
   has `.hover:bg-muted:hover` under `@layer utilities` → `@media (hover:hover)`. Measured in
   `e2e/keepTalking.spec.ts` on both phone engines at 360px with touch: `(hover: hover)` is false,
   and after a tap "Another question" (think, WebKit and Chromium) and "Finish" (rec, Chromium)
   have the panel's background, `rgb(255, 255, 255)`, at opacity 1. The run 1 note came from a
   reviewer that reads code only (the factory UI reviewer has Read, Grep and Glob); that it was
   ever seen on a screen is not established. Not tested: an Android phone that reports
   `hover: hover` with a touch screen; there the sticky hover would remain, and the proposed
   class would not change it either.
2. **A refused play says so** (`TakeResult.tsx`): `play()`'s rejection marks the take, which
   shows `playFailed` under its facts until a later play of it succeeds. Only the rejection is
   handled, not the `<audio>` element's `error` event: a broken source rejects `play()` as well,
   and the learner sees the line when they asked to listen, not before.
3. **The locked page gets its own intro** (`introLocked`), rather than no intro: the locked page
   is where a learner decides whether a course is worth buying, and a sentence about the game
   helps that, as long as it names no control (no level, no spin).
4. **`getBonusWords`' 1,000-word cap stays**, now documented: the pool is a random 50, so ignoring
   `next` loses nothing that matters, while the account export rejects a reply with a next page
   (0250).

## Revisit if

A learner reports grey buttons on a real phone (then measure `matchMedia("(hover: hover)")` on
that device before changing a class), or run 2 counts or lights up bonus words from the whole list.
