# 0266 — Lesson sidebar: the current lesson's row returns to the top

Ad hoc (owner, 2026-11-29). A fix to the lesson sidebar of 0265. Not a board card.

## Context

Claude reproduced this in the owner's browser: localhost:3000, 1440x800, signed out,
`/courses/fine-thanks-and-you/and-you-coffee`. Clicking a chapter under "In this lesson" set the
URL to `#chapter-h-11`, scrollY 5396. Then clicking the current lesson under "Course" (the row
with `aria-current="page"`) made Next drop the hash, and scrollY stayed 5396. The learner expects
the lesson to start again from the top, and stays inside a chapter.

Cause: the row was a `<Link>` to the page already open. The App Router scrolls on a navigation
only when a segment changes. That is an assumption read from the behaviour above, not traced in
Next's source here. The course page to lesson 1 lands at scrollY 0 (measured in the same session),
so a navigation between pages is left alone.

## Decision

1. **The click rule.** The current lesson's row is a plain `<a href>` to the lesson, still with
   `aria-current="page"`. Ctrl, Cmd, Shift, Alt and middle clicks keep their browser meaning. A
   plain primary click (button 0, no modifier):
   - is prevented;
   - clears a set hash with `history.replaceState(history.state, "", pathname + search)`. Next 16
     syncs `replaceState` with its router, and `history.state` carries its tree, so it is kept;
   - calls `window.scrollTo({ top: 0 })`, `smooth` unless `prefers-reduced-motion: reduce`, then
     `auto` (CarouselStepButton's `matchMedia` precedent);
   - calls `onNavigate`, so the phone sheet closes.

   Every other lesson row is still a `<Link>`, unchanged.
2. **The focus rule.** LessonBand's `<h1>` has `id="lesson-title"` and `tabIndex={-1}`. It stays a
   Server Component. After the scroll the row focuses it with `{ preventScroll: true }`, so a
   keyboard user's next Tab starts at the top. When there is no such element (Studio preview,
   tests), focus is left where it was. No outline class was added. The base styles only set the
   outline's colour (`* { outline-ring/50 }`, `app/globals.css`); whether the browser draws its
   own focus ring on the heading follows its `:focus-visible` heuristic (likely after a keyboard
   Enter, not after a mouse click). That is not measured.

## Evidence

- `LessonStrip.contents.test.tsx`, three tests:
  - a plain click is prevented, `scrollTo` gets `{ top: 0, behavior: "smooth" }`, the hash is
    cleared with `history.state` kept, the heading is focused, and the sheet closes;
  - a Ctrl-click is not prevented and does not scroll;
  - positive control: another lesson's row is not prevented and does not scroll (no app router
    in jsdom, so `next/link` leaves the click to the browser).
- `npm run budget:local` (Supabase `http://127.0.0.1:54321`), before and after:
  - true-or-false 273,186 to 273,437 B, of 268 KB;
  - applied-practice 301,799 to 302,050 B, of 296 KB;
  - `/runs/c0050000-…f1a1` 186,602 B over its 179 KB both times. This was over before the change.

## Not measured

- The fix in a real browser: the scroll, the hash and the focus ring.
- A signed-in learner going from a lesson to another lesson.
- A phone engine (WebKit or Chromium at 360px).

## Revisit if

- Next starts scrolling to the top on a same-URL `<Link>`.
- The sheet should keep the learner's place instead.
