# 0328 — PlainImage: next/image's markup without its client JS on the English surface

2026-12-17, ad-hoc (owner, in session: "work on the proposed card in this session, don't create
a new card"; the card was proposed in VIS-008's evidence on #416). Amends 0327 Decision 9.

## Context

0327 found that any import from `next/image`, `getImageProps` included, ships its client
component, because `next/dist/shared/lib/image-external.js` requires `client/image-component`
at module level: 6047 B gzip in the buy page's own chunk. 0327 worked around it on the buy page
with a server-only helper. Eight more English call sites used `<Image>`: `CourseCard`,
`CourseHero`, `/my`'s course rows, `HeroBio`, `DinoArt`, `DinoTalker`, and the lesson player's
`ImageBlock` and `MatchingContentView`. Some render inside Client Components (`CatalogueBrowser`,
`DinoStage`, `LessonPlayer`), so a server-only helper could not reach them. None uses
`placeholder`, `onLoad`, `onError` or a `ref`.

## Decision

1. **`app/components/PlainImage.tsx` replaces `<Image>` on the English surface** and replaces
   0327's `serverImageProps.ts`. It takes next/image's props, calls the two modules
   `getImageProps` itself calls (`get-img-props`, `image-loader`) with the bundler's
   `__NEXT_IMAGE_OPTS`, and renders a plain `<img>` in next/image's attribute order (`loading`
   before `src`, `sizes` and `srcSet` before `src`, for Safari) with `data-nimg`. It has no hooks,
   so Server and Client Components can both use it. `preload` (formerly `priority`) registers the
   same `ReactDOM.preload` next/image's `ImagePreload` does; `CourseHero` now passes `preload`,
   since `priority` is deprecated in Next 16.
2. **Studio and the quiz platform keep `next/image`.** Studio has no JS budget (0109), and the
   quiz platform is frozen (0280).
3. **Not for** `placeholder`/`blurDataURL`, load or error handlers, or a `ref`. Those props are
   removed from `PlainImageProps`, so `tsc` refuses them; use `next/image` there.
4. **Future courses need nothing.** The component sits in the shared components every course
   renders through. It loads covers, lesson images and matching pictures through the same
   optimiser, `remotePatterns` and sizes as before (the parity test below).

## Evidence

- `app/components/PlainImage.test.tsx`: for each call site's prop shape (9 cases), PlainImage's
  server markup is byte-identical to `next/image`'s, `/_next/image?url=` present when optimised,
  React's preload `<link>` present for eager and preloaded images. 9 passed. The test's first run
  caught two differences in the first draft (no `data-nimg`, a different attribute order), both
  fixed before these figures.
- `npm test`: 313 files, 3658 tests passed. `npm run check` exit 0.
- e2e, one spec at a time (the full `npm run e2e` was stopped by the memory guard, exit 4, "194
  processes in the tree (cap 40)", lowest free commit 12767 MB; not bypassed): smoke 6 passed,
  signedInHome 8, lessonRestore 6, lessonScroll 6, accountPill 4, checkout 4, onboardingQuiz 16,
  lessonNotebook 17 + 1 skipped, selectionSave 43 + 1 skipped. catalogueFilters (14 failed, 2
  passed) and dinoGame (8 failed, 2 passed) fail identically with this change stashed (the
  control): the local stack has 7 published courses but 3 listed (`select count(*) filter
  (where status='published' and listed)`), and the specs expect 7 cards. Not caused by this
  change; the local data is out of step with those specs. One checkout run failed once in
  Chromium after the stopped full run and passed 4/4 on the rerun.
- Browser, `next start` on the local stack, 360x740: `/`, `/courses`, `/courses/future-imperfect`,
  `/dino`, `/my` (prog002-learner) all 360/360. The local-file images (`/images/alina.jpg`
  through the optimiser, the dino art unoptimised) loaded; every cover carried `data-nimg="fill"`
  and the optimiser's srcset. The covers themselves did not load locally: Next's optimiser
  refuses the local stack's `127.0.0.1` ("resolved to private ip"), as before this change.
- Not measured: an image block or a picture-matching item in a browser (no local published
  lesson has either; the parity test covers their markup); `/dino`'s runner art (0 `<img>` on
  load at 360; not traced); a real phone; covers loading from hosted storage.

## Budget

`npm run budget:local`, `Supabase: http://127.0.0.1:54321 (--local: the local stack)`, before =
the run after 0327's commit, after = this change; "All routes within budget." (before: one OVER,
`applied-practice`, 0326):

| route | before (B) | after (B) | delta | budget |
|---|---|---|---|---|
| `/` | 198136 | 193194 | -4942 | 202 KB |
| `/` (phone) | 191038 | 186096 | -4942 | 194 KB |
| `/courses` | 180717 | 178821 | -1896 | 184 KB |
| `/dino` | 180575 | 175366 | -5209 | 189 KB |
| `/courses/future-imperfect` | 181228 | 176159 | -5069 | 182 KB |
| `/courses/play-006-smoke` | 181228 | 176159 | -5069 | 182 KB |
| `/courses/coh005-fixture` | 181228 | 176159 | -5069 | 181 KB |
| `/my` | 179729 | 174504 | -5225 | 182 KB |
| `/courses/future-imperfect/true-or-false` | 275354 | 275261 | -93 | 269 KB |
| `/courses/future-imperfect/applied-practice` | 304174 | 304088 | -86 | 297 KB |
| `/login` | 295462 | 295463 | +1 | 380 KB |
| every other measured route | | | +6 | |

Where an image renders inside a Client Component (`/courses`, the lesson pages), the loader and
`get-img-props` still ship in that component's chunk (`0wy-kz6_t4_2f.js` for `/courses`,
`0ysr_psv9-w1g.js` for the lesson pages, both without `ImageConfigContext`), so only next/image's
component wrapper leaves those routes. The +6 B on the other routes is not traced (hypothesis,
unverified: a module id or chunk reference in the shared layout chunk).

## Revisit if

- A Next upgrade fails `PlainImage.test.tsx` or the build at the internal imports.
- An English image needs a blur placeholder, a load handler or a ref.
- `next/image` stops requiring its client component at module level.
