# 0275 — Landing catalogue filters: the selection is the URL

SHELL-041 (#356), under 0271 (owner picks, 2026-11-30). Decided unattended (`--no-approval`).

## Decisions

1. **Price and counts as the card's defaults said.** `coursePrice` (lib/catalogueSummary.ts) is "paid"
   when a counted lesson is `entitled`, "free" when none is, null when no lesson counts. An unselected
   chip counts the courses that match with its group's selection replaced by that chip alone
   (`buildChips`, lib/catalogueFilter.ts); a selected chip shows × and keeps existing even if no
   course carries it, so a link can always be undone. A 0 chip is dimmed with `aria-disabled` (not
   `disabled`: it stays reachable and a screen reader can say it is off).
2. **The read grows by one query, not zero.** `getPublishedCourses` still embeds everything in its one
   courses query (lesson `access_level` and `course_topics(topic_code)` added); the active topics are a
   second small query (`getCatalogueTopics`, in parallel). Before: 1 query on `/`. After: 2. The
   alternative, embedding `topics` through the link table, would return every label once per
   course and could not return a topic no course carries, which the filter does not need but Studio
   might. A failed topics read gives no topics (no Topic group, no topic lines), not a failed landing.
3. **The URL is the state, read with `useSearchParams`, not a prop plus `useState`.** The card asked
   for page.tsx to read `searchParams` and hand the selection down. That was built first and failed
   in the e2e: after `history.replaceState` and a Back from a course, Next restores the entry's
   client tree rendered with its ORIGINAL props, so the page showed all courses under a filtered
   address. `useSearchParams` renders the request's params on the server (the first render is
   filtered, no flash) and follows `replaceState`, so a copy in `useState` is gone and the two cannot
   disagree. page.tsx therefore does not read `searchParams`.
4. **`replaceState(null, …)`.** Next skips its router sync when handed its own history state
   (`window.history.state`), so `useSearchParams` never saw the change. Measured: with the state
   passed, 6 e2e cases failed; with `null`, all pass.
5. **Chips are buttons, not links**, as the card's default; the phone's one-line group hides its
   scrollbar (`[scrollbar-width:none]`), so the chip cut at the edge is the cue that the row scrolls.
6. **Shown topics on a card** are the course's active topics, selected ones first, then position order
   (`cardTopics`).

## Evidence

- `npx vitest run lib/catalogueFilter.test.ts lib/catalogueSummary.test.ts`: 29 passed (owner's example
  (A2 or B1) and (Songs or Conversational) over a known fixture; positive controls beside every
  negative).
- `npm run e2e -- e2e/catalogueFilters.spec.ts`: 12 passed, WebKit iPhone 13 and Chromium Pixel 7 at 360px,
  every measured state `scrollWidth/innerWidth 360/360`.
- `npm run budget:local` (Supabase `http://127.0.0.1:54321`): `/` 196,634 B before, 198,329 after (of 202 KB =
  206,848); `/` phone 189,557 before, 191,252 after (of 194 KB = 198,656). Free lesson (true-or-false)
  274,071 to 274,089 (of 274,432). `/runs/…f1a1` is over budget before and after (pre-existing).

## What would make us revisit it

- A `/courses` page or search (0271).
- The catalogue grows so far that counting every chip per render costs visibly (it is courses × chips,
  trivial at 7 and at ~27).
- Next changes how `replaceState` syncs `useSearchParams`.
