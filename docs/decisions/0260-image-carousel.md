# 0260 — Adjacent lesson images show as a carousel

Date: 2026-11-29. Ad hoc (owner request), no board card.

## Context

An image theory block holds one image (`lib/lessons/theoryBlocks.ts`,
`ImageBlockSchema`). An author who adds several images adds several image
blocks, and the player drew them one under another. The owner asked for a
carousel with an order number ("1/5, 2/5").

## Options

- **A. Group at render time.** Two or more image blocks in a row, with no other
  block between them, draw as one carousel. Nothing stored changes.
- **B. An explicit carousel block** (an `images[]` block, or a new type). The
  author chooses it, but it is a schema change that touches
  `lib/lessonImages.ts` (sweep, duplicate, delete), `lesson_teaser` (migration
  055), the importer prompts and a new Studio form.

Budget: the arrows need client JS in the player chunk, which every lesson
loads, and the free lesson had 89 B of headroom (266,151 of 266,240 B, measured
below). Options: raise its limit, lazy-load the arrows (a loader stub still
costs every lesson, 0153), or no arrows.

## Decision

Owner, 2026-11-29: **A, and raise the limit.**

1. `groupImageRuns` (`lib/lessonPlayer/imageRuns.ts`, tested) turns a run of
   two or more adjacent image blocks into one carousel entry, keyed by its
   first image's id. A single image is unchanged. Audio and video never join a
   run. Existing lessons with adjacent images become carousels with no edit.
   To stack images, an author puts another block between them; the image form
   and the Studio Guide say so.
2. `ImageCarouselView` (`app/components/lesson-player/blocks/ImageCarousel.tsx`):
   a horizontal scroll track that snaps one slide at a time, so a phone swipes
   with no JS. Every slide carries its own "N / M" badge, so the number is
   right before hydration and needs no index state. Each image keeps its size
   and caption; the track is as tall as its tallest slide, so moving between
   slides never moves the page.
3. Arrows (`CarouselStepButton.tsx`, client) from `sm` up; each slide draws its
   own pair (none past the ends). A press scrolls the neighbour into view and
   moves focus onto its arrow, so repeated Enter keeps going.
4. The sign-in teaser (`LessonUnavailable`, a Server Component) uses the same
   carousel without arrows, keeping the track's scrollbar as the mouse's way
   through: a client component there would be a new client entry on the lesson
   route (0104 Decision 2).
5. The free lesson's budget (`scripts/budget.ts`, true-or-false) goes from 260
   to 262 KB.

## Measured

Local stack (`http://127.0.0.1:54321`), `next build` + `next start`, Playwright
Chromium, a scratch version of `future-imperfect/true-or-false` with three
adjacent images (one Small) and one single image, removed after (count 0,
published version restored).

- 360px: `npm run viewport360 --expect="3 / 3"` 360/360. Track 328 px, slides
  328 ×3, badges 1/3, 2/3, 3/3, arrows hidden; a 0.7-slide scroll snapped to
  328. The single image stayed outside the carousel.
- 1280px, light and dark: document 1280/1280, track 672×398, slides 672 ×3.
  Next: scrollLeft 0 → 672, focus on slide 2's Next; Enter: 1344, focus on
  slide 3's Previous; the track's height stayed at 398. 0 page errors.
- Teaser (access set to signed-in, then restored): one carousel, no buttons,
  scrollbar `auto`; 360/360 and 1280/1280.
- `npm run budget:local`: true-or-false 266,151 → 267,111 B, applied-practice
  294,764 → 295,724 B (of 290 KB); every other route identical.
  `/runs/…f1a1` is over its budget before and after (186,434 B).

Not measured: a phone, Safari, the Studio preview in a browser (it renders
`LessonPlayer`), real bucket images (the local optimizer refuses `127.0.0.1`,
so the check used data URLs).

## Revisit if

- An author needs adjacent images stacked often enough that a block in between
  is a burden: then an explicit per-image "start a new carousel" flag (option
  B in part).
- A screen reader pass finds the per-slide group labels insufficient.
