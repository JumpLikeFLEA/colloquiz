# 0268: The lesson rail fits a laptop screen and sits clear of the strip

VIS-007 (#352). Amends 0265 Decisions 1-2: same three panels, same two doors, new geometry, the
course folded and the notebook shorter.

## Context

The owner's first look at 0265 on localhost (2026-11-29): the rail hugged the progress strip and the
reading column, left empty space on its left, and on a small monitor scrolled on its own, so the
learner had two scrollbars. Options seen in chat: A (one rail, the course folded to one row), B
(course on a left rail, chapters and notebook on a right one; tight at 1280), C (tabs; hides one list
with no summary, and costs more JS than the free lesson's remaining ~1 KB), D (the course list as a
menu on the band's "Lesson N of M" pill; scrolls away with the band). The owner chose A.

## Decisions

1. **Vertical.** The rail's wrapper starts at the column's top padding (`top-4`), so its first row is
   level with the first block. It sticks 1.5rem under the strip: the strip is `h-12` plus a 2px
   border (3.125rem, 50 px measured signed in and out), so `top-[4.625rem]`. Max height
   `100dvh - 5.625rem`, 1rem left at the bottom.
2. **Horizontal.** 15rem wide, in the left gutter. Gap to the reading text:
   `clamp(2rem, (gutter - 15rem) / 2, 6rem)`, where the gutter is `50cqw - 21rem` (half the page
   minus half the 42rem reading measure). The rail is centred in what the gutter leaves until the
   gap reaches 6rem. `cqw` reads LessonFrame's wrapper, now `@container`, because `vw` includes the
   scrollbar. Left margin is at least 24 px at the 1280 px `xl` threshold, so no extra guard.
   Every column child is at the 42rem measure (blocks, headings, practice cards, the previous-best
   note, the completion), so the rail never covers a block.
3. **The course folds.** A native `<details>` like ChapterSection (0264): no JS of ours, nothing
   stored, no `display:flex` on the `<details>`. Its `<summary>` (`min-h-11`) holds the same h2,
   "Lesson N of M" from `alliengllCopy.player` and a ▼ that turns. Accessible name: heading
   "Course", then "Lesson 1 of 9 , list of lessons". Closed on load when the lesson has chapters,
   open when it has none (owner). The list inside is 0265's, unchanged. The phone sheet renders the
   same component, so it folds too. `group` sits on the `<details>`: `group-open:` matches `[open]`,
   which the `<summary>` never has.
4. **Notebook, shorter.** The lead line is gone. "Open" is a text link right of the heading,
   accessible name "Open your notebook", 44 px tall. "Add a phrase" stays.
5. **Section gap `gap-3`** (was `gap-5`), allowed by the owner's amendment of 2026-11-29 if the rail
   did not fit. At `gap-5` it measured 566/550 at 1366x640. Rows stay `min-h-11`; headings keep `mb-2`.

## Measured

Local stack, `next build` + `next start`, Edge with real scrollbars, on
`/courses/fine-thanks-and-you/and-you-coffee`. Locally that course is a draft, so it was published on
the local stack for the run and restored after (state diffed identical).

**Baseline.** The owner accepted this baseline on 2026-11-29. Local: 8 chapters, every lesson open, rail scrollHeight
862/720. The card's figures came from the owner's dev server on the hosted database: 6 chapters,
pills on lessons 2-9, 850/720. Positions matched exactly (strip 429 = rail top, first block 445,
scrolled 64, rail 113-353, text 377).

**After.** Strip 50 px, signed in and out:

| viewport | rail top / first block | stuck at | rail L-R | text | gap | rail |
|---|---|---|---|---|---|---|
| 1280x720 out | 445 / 445 | 74 | 25-265 | 297 | 32 | 446/446 |
| 1440x800 out | 445 / 445 | 74 | 68-308 | 377 | 69 | 446/446 |
| 1920x1080 out | 445 / 445 | 74 | 281-521 | 617 | 96 | 446/446 |
| 1366x640 in | 445 / 445 | 74 | 50-290 | 340 | 50 | 550/550 |
| 1280x720 in | 445 / 445 | 74 | 25-265 | 297 | 32 | 550/550 |

Signed in, folded, sections are 390 (In this lesson, 8 rows) + 44 (Course) + 92 (Notebook) + 2 × 12.
At 1366x640 the rail fits with 0 px to spare.

**Budget.** `npm run budget:local`, Supabase local:
- true-or-false: 273,438 to 273,761 B of 274,432.
- applied-practice: 302,051 to 302,374 B of 303,104.
- Every other route is identical. `/runs/…f1a1` is over its budget before and after.

## Revisit if

- Learners miss the lesson list.
- A lesson has so many chapters, or so many two-line titles, that the rail scrolls again at
  1366x640: there is no slack now with eight one-line chapters.
- The strip changes height: 4.625rem is written against it.
