# 0265: Lesson sidebar ("Contents")

Step 3 of three (owner, 2026-11-29; 0263 duplicate block, 0264 collapsible chapters).

## Decisions

1. **Three panels in one lazy chunk** (`LessonContents.tsx`): "In this lesson" (chapter links with
   answered/total, current chapter highlighted), "Course" (every lesson, current one `aria-current`,
   a tick when complete, pills "Sign in to open" / "Paid" / "Not open yet"; no lock, no forced
   order) and, signed in only, "Notebook" (Add a phrase, link to the notebook on this course).
2. **Two doors** (`ContentsLoader.tsx`): from `xl` (1280px) a rail left of the reading column,
   its chunk loaded through `matchMedia`; below `xl` a "Contents" icon right after the strip's back
   link, opening a panel portalled to `<body>` (the strip's backdrop-filter would capture `fixed`).
3. **One notebook dialog, two doors**: the owner moved from the strip button to `NotebookDialogHost`
   with a context; the strip's button is `xl:hidden`, the rail's does the same job. Focus returns to
   the door that opened it.
4. **Anonymous visitors get the sidebar** (option (a)). The rail's chunk loads at desktop width and
   counts in the budget, so the owner raised the limits.
5. **Selection**: `[data-lesson-aside]` is excluded from the Save chip's scope.
6. The notebook panel does not list phrases saved from this lesson: that needs a new read.

## Budget (`npm run budget:local`)

true-or-false 267,853 -> 273,186 B; applied-practice 296,466 -> 301,799 B. Rail disabled (stub and
plumbing only): 269,013 B. Limits raised by the owner: 262 -> 268 KB and 290 -> 296 KB. Other routes
within 0.1 KB.

## Verification

`LessonStrip.contents.test.tsx` (10), `lib/lessonPlayer/contents.test.ts`. Not measured: 360px,
1280px and 1440px in a browser, the e2e phone engines, geometry of the rail, the observer-driven
current-chapter highlight, no seeded lesson has chapters.

## Revisit if

Learners ask to see their saved phrases in the panel (needs a read); or the budget is tightened again.
