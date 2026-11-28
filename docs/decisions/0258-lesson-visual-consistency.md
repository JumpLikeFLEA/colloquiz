# 0258 — Lesson page: table frame, one column, one exercise text size, matching

Status: decided (owner, chat, 2026-11-28); ad hoc, no card. No migration, no new dependency, no
new token, no hosted write.

Supersedes the table half of docs/decisions/0043 (the "fit" band) and 0079 Decision 11's "table
keeps its own FIT band". Everything else in both stands.

## Context

The owner reviewed the learner's lesson page on grid paper and raised four points:

1. Tables are hard to see on the paper; their borders are barely recognisable.
2. Element sizes in a lesson vary too much. Large audio-script tables, small tables and exercise
   cards sit at different widths and text sizes.
3. The line between a table's EN and RU columns is almost invisible.
4. In a matching exercise, the statement and its placed answer use different fonts. The chosen
   answer should also be highlighted, with a thin border in the app's style.

Measured before any change (local stack, `next build` + `next start`, Edge; a scratch course
`vis-scratch/truck` copying the `no-way/no-way-the-truck` draft: 4 tables, 3 of them collapsed, and
2 matching items; script in the session scratchpad):

- **Tables.** At 1280 the four table frames were **907, 672, 992 and 907 px** wide. Exercise cards
  and text are 672. Frame, row lines and fill were `1px rgba(0, 0, 0, 0.1)` with a transparent
  fill, so the grid lines showed through the cells, and the column lines were `0px`.
- **Text.** Table cells were 16px/400 at 1280 and 14px/400 at 360. Exercise text was 14px at both.
- **Matching.** The statement was **14px/400**. The placed answer was **16px/500** at both 1280 and
  360. A bank chip was 14px/500, and so was a multiple-choice option. Cause: the base layer's
  `button { font-size: var(--text-base); font-weight: var(--font-weight-medium) }`
  (`app/globals.css`, `@layer base`). The placed answer is a `<button>` with no size class of its
  own, so it takes 16px from that rule instead of inheriting the slot's `text-sm`.
- **Matching states.** A filled slot was `rgba(0, 0, 0, 0.1)` on white, the same as an empty one.
  The selected slot was `rgb(91, 63, 217)` on `rgb(242, 240, 252)` (light), with no ring.

## Decisions (the owner's picks, chat, 2026-11-28)

1. **The table gets a paper frame.** The wrapper is `border-2 border-ink bg-card rounded-xl`: the
   paper panel's ink outline without the offset shadow, so a table reads as content, not as a
   card. The header row is `bg-muted` with a `border-ink/30` 2px bottom line and semibold text.
   Row lines are `border-ink/30`. Column lines are `divide-x divide-ink/30`, which is what
   separates EN from RU. `ink/30` is the calendar's inner-line precedent (0193). There is no new
   token and no hex literal. The light/dark theme flips `--ink` with the theme.
   Picked over a lighter frame (1px `ink/30` outline, `ink/20` inner lines).
2. **Every table sits at reading width**, like every other block. `FIT_WIDTH_CLASS` and the "fit"
   band are deleted. So is `lib/lessonPlayer/blockWidth.ts` with its test: with one band left it
   would have returned "reading" for every block. `LessonPlayer`'s `widthClassFor` now picks only
   between the heading's centred class and reading width. A table wider than 672px scrolls inside
   its own frame, the fallback it already had. `lg:min-w-0` stays, so a text table wraps.
   Picked over keeping the fit band with a lower cap.
3. **Exercise text steps up to 16px at `lg`**, matching theory (`THEORY_BODY_TEXT_CLASS`). A new
   `PRACTICE_TEXT_CLASS = "text-sm lg:text-base"` in `practice/practiceClasses.ts` covers what an
   exercise offers and what the learner places: options, statements, ordering rows and their
   numbers, matching statements, slots and chips, bucket statements, slots sentences, gaps and
   chips. The exceptions are class functions already written as literal strings
   (`optionClassName`, the slots and bucket class strings), which get the same two classes
   written out. Controls stay `text-sm`: Check, True / False, "Tap to match" and the `text-xs`
   notes. Nothing changes below `lg`. Picked over theory down to 14px and over tables only at 14px.
4. **A `<button>` that carries content takes `font-normal`.** This covers multiple-choice options,
   matching placed answers and bank chips, bucket statement chips, and slots chips and gaps. The
   base `button` rule is not changed: it is shared by Colloquiz and Studio.
5. **Matching slots show their state before Check** (`slotStateClassName` in
   `MatchingRenderer.tsx`):
   - selected (tapped, waiting for a chip): `border-brand bg-brand-subtle ring-2 ring-brand/30`;
   - filled: `border-brand bg-brand-subtle/40`, a thin brand outline, so a matched row reads
     apart from an unmatched one;
   - a drag over it: the full `ring-2 ring-brand`, as before;
   - after Check: neutral, because the row's success or destructive tint carries the result.

   These are the `--brand*` tokens, which are violet on the English surface. Used bank chips were
   also offered for a highlight and not picked; they keep their count badge only.

The Studio preview and the sign-in teaser use the same components, so they change with the
lesson page, by design: the preview is the learner's view.

## Measured after

Same setup as the "before" figures:

- **Tables.** At 1280 all four tables are **672 px** wide; at 360, 328 px. Frame: 2px
  `rgb(30, 26, 58)` (ink) on `rgb(255, 255, 255)`. Row and column lines: 1px ink at 30%. In dark
  mode the frame is `rgb(242, 240, 250)`.
- **Matching.** Statement, placed answer, bank chip and multiple-choice option: **16px/400** at
  1280 and **14px/400** at 360.
- **Matching states.** Filled slot: `rgb(91, 63, 217)` border on brand-subtle at 40%. Selected
  slot: the same border, `rgb(242, 240, 252)` fill, and a 2px brand ring at 30%.
- **Overflow.** `scrollWidth/innerWidth` is 360/360 (`npm run viewport360
  --expect="Show the text"`), and 1280/1280 in light and dark.
- **Budget** (`npm run budget:local`, Supabase `http://127.0.0.1:54321`), before → after in bytes:
  - true-or-false: 266,218 → 266,144, limit 266,240;
  - applied-practice: 294,686 → 294,755;
  - every other route: within 0.1 KB;
  - `/runs/…f1a1`: 186,418 → 186,434, limit 179 KB, so over its budget before this change and
    after it.
- **Server crash.** In the after run, `next start` exited early with code 3221226505
  (0xC0000409) after `/my/messages`, so `/my/settings` and `/courses/coh005-fixture` failed with
  `ERR_CONNECTION_REFUSED`. A rerun with `npm run budget -- --url` against a server started with
  the local stack's env measured all 21 routes; those two were identical to before
  (205,941 B and 180,711 B). Cause of the exit: not investigated (unknown).

## Revisit if

- A table genuinely needs more than 672px to read: a 5-column conjugation chart, or a table
  whose scroll hides its point. The fix then is a per-block width the author chooses, not the old
  automatic band.
- 16px exercise text makes a dense item (a long True / False grid, a 12-row matching) too tall on
  a laptop screen.
- The base `button` rule is ever narrowed. Some of the `font-normal` classes then become redundant.
