# 0270 — Lesson sidebar: framed cards and chapter states

Ad hoc (owner, 2026-11-30): the lesson sidebar (the rail from `xl` and the phone sheet) restyled to
the owner's mock. Styling only: no new progress data and no new fetch. Amends docs/decisions/0265
(row height on the desktop rail) and 0268 (look of the panels; its geometry stands).

## Context

0265 drew the sidebar as three plain sections on the grid paper; 0268 made it fit a laptop screen
(rail 550/550 at 1366x640 signed in, folded, 0 px spare). The owner's mock frames the panels as cards,
draws a status circle on every row, puts the current chapter on a violet pill and adds a lesson total
to the "In this lesson" heading.

Inventory before the change (`app/components/lesson-player/LessonContents.tsx` at 2cf9b55):
- Per-chapter `answered/total` from `progress.chapters` (`chapterOutline`, lib/lessonPlayer/contents.ts),
  shown while a chapter was not all answered; a green check when it was.
- The current chapter: `aria-current="location"`, decided by an IntersectionObserver plus
  `currentChapterId`; drawn in `bg-brand-subtle`.
- No "not started" marker of its own, and no lesson total.

So every state in the mock already had data; the total is the sum of the rows' counts, computed where
they are.

## Decision

1. **Two cards**, `gap-4` between them: "In this lesson", then the Course row, a 1px `--border` divider
   and Notebook. Signed out, the second card holds the Course row only, with no divider; a lesson with no
   chapters has no first card; no card is drawn empty. Card: `bg-card`, a 1px `border-ink`
   (`dark:border-comic-frame`, because `--ink` is near-white in dark), `rounded-xl`, `p-2`, no shadow.
   The rail stays the one scroll container.
2. **Headings** are an eyebrow: uppercase `text-xs font-semibold tracking-wider text-muted-foreground`,
   `px-3`, so their left edge sits on the status circles. The right side: the lesson total (sum of the
   rows' counts; absent when the chapters have no exercises), "Lesson N of M ▼", "Open".
3. **Rows** (chapters and the opened course list): a 16px status circle, `gap-3`, `px-3`, label
   `text-sm`, count right-aligned. **36 px (`xl:min-h-9`) on the desktop rail, 44 px (`min-h-11`) in the
   phone sheet** (owner, 2026-11-30), amending 0265's 44 px for the desktop rail only. 36 px is above
   WCAG 2.5.8's 24 px. The sheet opens only below `xl`, so the breakpoint is the switch. Heading rows,
   the Course summary and "Open" follow the same rule. 2px between rows.
4. **Status circles**, 1.5px rings:
   - done: `bg-highlight`, ring and check in `--highlight-foreground` (ink on the marker in both themes);
   - current: a ring in the pill's text colour (`border-current`) around a 6px `bg-highlight` dot;
   - not started: an empty ring in `--border`.

   A chapter is done when it has exercises and every one is answered (the strip's own rule, 0210). A
   course lesson is done as before (`lessonRowProgress`, live for this lesson).
5. **Current row**: `bg-brand text-white font-semibold`, `rounded-lg`; its count white. The current
   lesson in the opened course list is the same pill (`aria-current="page"` and 0266's return to the top
   unchanged). The focus ring is offset (`ring-offset-2 ring-offset-card`) so it shows around the pill.
6. **"Open"**: `PAPER_LINK_INLINE_CLASS` with a 1px underline, name "Open your notebook".
   **"Add a phrase"**: content width, `h-10` on the rail (`h-11` in the sheet), `px-4`, 2px ink border,
   card fill, `rounded-lg`, `Pencil` `size-4`, `text-sm font-bold`, no shadow. It is a local button,
   not a shared component.

### Token mapping

| Mock | Token |
|---|---|
| violet fill (#4B3FD8 sampled) | `--brand` (`bg-brand`, `text-white` on it: the app's existing pairing) |
| yellow (#F7DC4A sampled) | `--highlight` |
| ink on the yellow | `--highlight-foreground` |
| card frame, light | `--ink` |
| card frame, dark | `--comic-frame` |
| card surface | `--card` |
| divider, not-started ring | `--border` |
| eyebrows, counts | `--muted-foreground` |

## Measured

Local stack, `next build` + `next start`, Edge (headless), on `/courses/fine-thanks-and-you/and-you-coffee`
(8 chapters, 4 exercises). Locally that course is a draft, so it was published on the local stack for
the run and restored after: an md5 of its course and lesson rows read `268fbbc969dfa887a3b47fe00c3bc280`
before and after.

Rail `scrollHeight/clientHeight`, signed in, course folded:

| viewport | before | after | parts after |
|---|---|---|---|
| 1366x640 | 550/550 | 523/523 | card 1 356, card 2 151 |
| 1280x720 | 550/550 | 523/523 | card 1 356, card 2 151 |

Before, the parts were 390 + 44 + 92 with `gap-3`. Card 1's top is at 445, level with the first block
(445), as the old first row was. Signed out at 1440x800: 426/426 (was 446/446). The course opened
scrolls inside the rail as before (925 of 550 at 1366x640). Phone sheet at 360: document 360/360,
smallest row 44 px, light and dark. Keyboard focus on the current pill: `:focus-visible` true, a 2px
card-coloured offset and then the 2px `--brand` ring, both themes.

`npm run budget:local` (Supabase `http://127.0.0.1:54321`):
- true-or-false: 273,858 to 274,071 B of 274,432.
- applied-practice: 302,471 to 302,684 B of 303,104.
- Every other route identical. `/runs/…f1a1` is over its budget before and after.

## Differences from the mock left in

- A chapter with no exercises is never drawn done (the mock ticks "Before we start"): nothing records
  that a theory chapter was read, and adding that is new progress data.
- A done chapter keeps its count ("1/1") on the right; the check moved into the circle.
- The current chapter draws the current circle even when it is done.
- Not-started rings in `--border` are fainter than the mock's grey, most of all in dark (`--border` on
  `--card` is low contrast). The circle is decoration; the count and the pill carry the state.
- The lesson total counts exercises inside chapters only (the sum of the rows); an exercise before the
  first chapter is in the strip's count and not in this one. On the measured lesson both read 0/4.
- Course rows keep their number, as "1. Title".
- In the phone sheet the cards sit inside the sheet's existing framed panel, so the frame is doubled.
- "Add a phrase" is 44 px tall in the sheet (h-11), 40 px on the rail.

## Revisit if

- The rail stops fitting at 1366x640 (27 px spare now with eight one-line chapters).
- Theory chapters get a "read" state: then a chapter with no exercises can be drawn done.
- The not-started ring is reported as invisible in dark: a stronger ring needs a token decision.
