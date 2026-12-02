# 0277 — Signature phrases, the talking-dino block, and the catalogue at `/courses`

Ad hoc (owner, 2026-12-01). Spec: the owner's `dino-courses-spec.md` (a landing section where the
small dino from the hero comic says English phrases, each leading to the course that teaches it,
plus a secret runner game). The game's own choices are in 0278. This file grows with each step of
the plan; a section is added in the commit that makes its decision.

## Owner answers (2026-12-01)

1. The dino block goes on the landing. The filtered catalogue (SHELL-041, 0275: filter chips and the
   card grid) moves to its own page, `/courses`.
2. The dino's split SVG parts (body, tail, spikes, eye and pupil, sweat drop) come from the owner's
   prototype `Main.dc.html`, to be stored in `docs/design/alina-cher/`.
3. The game page follows the saved EN/RU choice with no toggle (the `/my`, `/start` rule).
4. Phrases live in a new table, `course_phrases`, written only through an RPC (the `course_topics`
   pattern, 116), not a JSONB column on `courses`.
5. Approving the plan approved extending the EN/RU toggle to `/courses` (docs/handoff.md asks for
   this to be asked; the course pages already carry it, 0080).

## Decisions

### 1. Storage (migration 117)

**Revised by 0279 (2026-12-02):** 4–5 phrases per course, with a chip required, written by the
course import through `replace_course_phrases` (118, service role only). `set_course_phrases` is
dropped and the guard count is back to 50. The table and its read path below stand.

- `course_phrases(course_id, position 1–5, text_en, chip_label)`. `text_en` is trimmed, 1–80
  characters, one line; `chip_label` is optional, trimmed, 1–24 characters. The table's CHECKs hold
  these even for a service-role write.
- 0–5 phrases per course. The spec's "2–5" is a hint in Studio, not a rule: a course with one good
  phrase should not be blocked from saving it, and 0 is how a course leaves the dino block.
- A phrase repeated within a course (case and outer spaces aside) is refused (`duplicate`): the
  block would show the same line twice in a row.
- Reads follow the course: an `EXISTS` on `courses`, which is under the caller's RLS (116's
  policy), so a visitor reads a published course's phrases and an editor also a draft's. The
  landing's own query filters `status = 'published'` and `listed` as `getPublishedCourses` does.
- `set_course_phrases` replaces the whole list under a lock on the course row and calls
  `_studio_can_write` itself, so 083's coverage guard counts it (50 → 51 guarded functions,
  `supabase/verify/083_seat_freeze.sql`). A lapsed seat is refused like every other Studio write
  (0155).
- `duplicate_course` (107) does not copy phrases. A copy is a draft for a new course, and its
  author writes its own lines; copying would also mean re-emitting 107's function.
- Dropped from the spec: per-course "card colour/theme" (a new colour is a token decision, not
  course data) and "illustration" (the course already has a cover).

## Evidence

- Step 1 (local stack, `supabase_db_colloquiz`): 117 applied, then applied again (exit 0 both
  times). `supabase/verify/117_course_phrases.sql` prints `117 PASS: course_phrases full protocol`.
  The local stack was at 114 (115 and 116 missing); both were applied locally first. Then
  `083_seat_freeze.sql` prints `TCH-008 PASS: 083 full protocol (126 asserted cells)` with the
  count at 51, and `116_topics.sql` prints `CNT-020 PASS: 116 full protocol`.
- Hosted, through the hosted-apply gate (2026-12-01):
  1. Local: as above; `npm run check` exit 0; `npm test -- --maxWorkers=2` 259 files, 3045 tests
     passed, exit 0. Plain `npm test` failed 2, then 1, test in the lesson strip's dialog test
     under full parallel load; the file passes alone (18/18). Run from PowerShell: under Git Bash
     every suite fails ("reading 'config'") because the lowercase `d:/` path loads vitest twice.
  2. Print rule: latest migration before 117 is `116_topics.sql`; the latest `delete_my_account`
     body is in `112_notebook.sql` (not re-emitted).
  3. Probe before: `courses`, `can_edit_course`, `_studio_can_write` present; `course_phrases` null,
     `set_course_phrases` 0; latest version 116.
  4. Not destructive: a new table and a new function.
  5. `db query --linked -f supabase/migrations/117_course_phrases.sql` exit 0, then
     `migration repair --status applied 117 --linked`: "Repaired migration history: [117] => applied".
  6. Probe after: `course_phrases` present, `set_course_phrases` 1, rows 0, latest 117, guarded
     functions 51. `db query --linked -f supabase/verify/117_course_phrases.sql` exit 0 (the CLI
     prints no NOTICE lines; a raised `117 FAIL` exits 1, probed with a one-line DO block).
     Afterwards: `verify-117-%` courses 0, `@verify.test` users 0, `course_phrases` rows 0, the
     verify seats 0.

## Revisit if

- A course needs more than five lines in the block, or the partner wants a phrase in Russian too.
- The importer (CNT-018) should draft phrases: that is its own card.

### 2. Studio (step 3)

**Superseded by 0279 (2026-12-02):** the section below is removed. Studio shows the phrases
read-only (`CoursePhrasesCard`), and nobody types them.

- One section in the course editor, after Topics: up to five rows (phrase and optional chip label),
  reorder with arrows, one Save. The same rules as the SQL show under each row before the round
  trip (`phraseErrors`, lib/coursePhrases/phrases.ts), and Save stays disabled while any row has one.
- A failed read hides the section rather than showing an empty list, because saving an empty list
  would delete the course's phrases.
- The Studio Guide gains "Signature phrases" (lib/studioGuide/articles.ts).

### 3. The catalogue at `/courses` (step 4)

- `app/(english)/courses/page.tsx` draws the filters and cards that were the landing's "Courses"
  section (`CatalogueBrowser`, `CourseCard`, unchanged), under `BandTopBar` with the EN/RU toggle and
  the account pill, and an `h1` (`SectionHeading as="h1"`). `pageLangForPath` gives `/courses` the
  saved choice, so `<html lang>` and the footer follow it.
- The catalogue's strings moved from `landingCopy.ts` to `courses/catalogueCopy.ts`, word for word,
  because `landingCopy.ts` is landing-only by its own rule.
- The selection is still the URL; `replaceState` no longer appends `#catalogue`.
- Old links:
  - `/` with `level`, `topic` or `price` redirects to `/courses` with the same picks (server-side,
    in `page.tsx`). The browser carries the fragment across the redirect, so such a link ends on
    `/courses?…#catalogue`, which names nothing there and does nothing.
  - A bare `/#catalogue` stays on the landing: the courses block keeps `id="catalogue"`.
  - Every in-app link to `/#catalogue` (header "Courses", hero "All courses", the course page's back
    link, `/my`'s back link and empty state, the notebook's empty state, the quiz result's "See all
    courses") now goes to `/courses`. The two landing links are `Link` again: the plain `<a>` was for
    a same-page hash (2026-10-23 entry), which they no longer are.
- Until the dino stage lands (step 5), the landing's block is its header alone: "Catalogue /
  Courses", the subtitle, and "All N courses →" (N = listed published courses).

Evidence, step 4 (local stack, `http://127.0.0.1:54321`):
- `npm run e2e -- e2e/catalogueFilters.spec.ts`: 16 passed (WebKit iPhone 13 and Chromium Pixel 7,
  every state 360/360), including two new cases: an old filter link redirects with its picks, and the
  landing block links to `/courses` with "All 7 courses". `npm run e2e` (all specs): 96 passed.
- The spec's fixture (7 listed courses, `cal-demo` among them) is not what `seed-local-fixtures.ts`
  produces: the seed creates no `cal-demo` and lists only three courses; 088 listed the others only
  because they existed when it first ran. The first run here showed 3 cards and failed for that reason.
  Local data was brought to the spec's documented fixture by hand (three courses listed, `cal-demo`
  created as an A2 copy of `play-006-smoke` with one entitled lesson). Proposed as its own card.
- `npm run budget:local`: `/` 195,983 B (was 198,486 B in the 0276 run), `/` phone 188,906 B (was
  191,277 B), `/courses` 180,374 B desktop and phone (new entry, budget 184 KB). Lesson pages grew
  127 B (true-or-false 274,386 B of 274,432; applied-practice 302,999 of 303,104), not traced to a
  chunk; the one shared change is a regex in `lib/alliengll/surfaceLang.ts`. `/runs/…f1a1` is over
  its 179 KB before (0276) and after (186,634 B).
- Edge, light and dark, EN and RU: `/`, `/courses`, `/courses?level=B1` 360/360 and 1280/1280,
  `<html lang>` the saved choice; signed in (`prog002-learner`) `/courses` 360/360 and 1280/1280.

### 4. The landing stage, static (step 5)

- The block under the landing's "Courses" heading is `CoursesStage` (`app/(english)/CoursesStage.tsx`),
  laid out after the owner's prototype (`docs/design/alina-cher/Main.dc.html`): phrase chips, then the
  small dinosaur on a dashed ground line with a crossed-out "uhh… um" / "ээ…мм" and "before" / "было"
  beside it, its bubble, a hand-written "a course teaches this" / "этому научит курс" with an arrow, and
  the course's `CourseCard`. From `lg` one row; below it the stage stacks (dino, line with a down arrow,
  card) and the ground line runs under the dino only.
- The dinosaur is the prototype's drawing, not the hero comic's (`DinoTalker.tsx`), with its parts kept
  apart (tail behind the body, outline, three spikes with a flash each, the drop, eye and pupil) and
  named `dino-*` for step 6's CSS. The prototype's colours became tokens: ink lines, `--comic-dino-big`
  body, `--highlight` flash, `--brand-text` drop and `--brand` bubble shadow, `--card` eye and bubble,
  `--muted-foreground` crossed note. No new token.
- The prototype's per-course card colours and icons (a truck, a charger, cups…) are not ported: a
  course's look is its cover (Decision 1, "Dropped from the spec").
- Static: a Server Component rendered once per language by page.tsx (the `account` pattern, 0086).
  page.tsx computes today's rotation (`phraseRotation`, `daySeed`) once, so the first phrase is in the
  HTML and the browser never derives the order.
- Until step 6, each chip is a link to the course that teaches its phrase, and the dino is a drawing,
  not a button: a control that does nothing is not shipped, even for one commit. The chip of the phrase
  on stage is filled violet. Step 6 decides whether chips switch the phrase instead.
- The bubble and the chips carry `lang="en"` (English text inside a Russian page).
- With no phrase in the pool the stage is absent; the heading and "All N courses →" stay, so the block
  and `#catalogue` remain.

Evidence, step 5 (local stack, `http://127.0.0.1:54321`; four phrases added there by hand to
tricky-pairs, songs-enjoy-the-silence and future-imperfect beside no-way's five, which already
included an 80-character one):
- `npx tsx scripts/dino-stage-local-run.ts` (Edge, `next build` + `start`): `scrollWidth/innerWidth`
  360/360 and 1280/1280, light and dark, EN and RU (8 of 8), with 8 chips, the bubble, the dino and the
  card on the page, `<html lang>` the saved choice. With the bubble's text replaced by 80 characters (a
  52-letter unbroken word): its top 41 px inside the stage at 360 and 29 px at 1280, its right edge 0 and
  8 px inside, the page still 360/360 and 1280/1280. At 1280 the card's bottom plus its margin meets the
  ground line (1406 + 28 = 1434, the stage's bottom).
- `npm run budget:local`: `/` 195,983 → 196,076 B (+93 B, the stage's strings in `landingCopy.ts`, which
  the client `LandingContent` imports), `/` phone 188,906 → 188,999 B. Every other route identical to
  step 4's run (true-or-false 274,386 B, applied-practice 302,999 B, `/courses` 180,374 B);
  `/runs/…f1a1` 186,634 B is over its 179 KB before and after.
- Not measured: a phone, Safari, real cover images (the local fixtures' cover URLs don't resolve).

### 5. The dino moves (step 6)

- One client island, `DinoStage.tsx`, imported only by `CoursesStage`. The dinosaur's SVG and every
  course card stay server-rendered and arrive as props, so the island's own code is the state and the
  markup around them.
- Rotation: a new phrase every 4.2 s (the prototype's interval; 7 s since 2026-12-02, see the end of this file). It pauses while a mouse is over the
  block or focus is inside it, and a 44 px Pause / Play button (top right of the stage) stops it
  (WCAG 2.2.2). Under prefers-reduced-motion it does not start until Play is pressed, and the server
  snapshot assumes reduced motion, so nothing turns before hydration.
- The bubble's live region is `off` while the block turns by itself and `polite` otherwise, so a
  screen reader hears only phrases the visitor asked for.
- The chips became buttons (`aria-pressed`) that put their phrase on stage, as in the prototype,
  REVISING Decision 4's "each chip is a link": the card under the dino is the link to the course.
- The dino is a real button, "Next phrase" / "Следующая фраза", with the prototype's hand-written
  hint beside it.
- Motion is CSS only (`app/globals.css`, all inside `prefers-reduced-motion: no-preference`): bob,
  blink, the tail wagging on hover or focus, and on each change the spikes flashing in turn, the drop
  falling, the bubble popping and the card rising. `data-flash` alternates `a` / `b` so the flash
  restarts on every change (the prototype's two identical keyframes).
- The pupil follows the pointer only under `(hover: hover) and (pointer: fine)` with motion allowed,
  one update per animation frame, written to the element's style without a React render.
- The secret (three presses within 2.5 s reveal "псс… секретная игра →") moves to step 7, with
  `/dino`: until that page exists the pill would lead to a 404.

Evidence, step 6 (local stack, `npx tsx scripts/dino-stage-local-run.ts`, Edge, `next build` +
`start`):
- 360/360 and 1280/1280, light and dark, EN and RU (8 of 8), and with an 80-character phrase.
- Motion allowed, 1280: the first phrase turned within 4.8 s with the pointer off the block, and the
  live region was `off`. Pause, then the pointer off and focus out: unchanged after 4.8 s, the button
  then named "Play the phrases". "Next phrase" changed the bubble, `data-flash` set and the live region
  `polite`. Chip 5 (not the one on stage) set `aria-pressed="true"`, its phrase in the bubble and its
  course's card (`/courses/no-way`). Playing again with the pointer on the dino: unchanged after 4.8 s.
  The pupil moved to `translate(2.84px, -2.04px)` after a pointer move.
- Reduced motion, 1280: unchanged after 4.8 s, the button "Play the phrases", the live region
  `polite`; the spike's computed animation `none` before and after a press.
- A 360 phone context with touch: 360/360 after tapping the dino, the bubble changed, the pupil
  untouched (no fine pointer).
- `npm run budget:local`: `/` 196,076 → 199,983 B of 206,848 (+3,907 B, the island), `/` phone
  188,999 → 192,906 B of 198,656. The lesson pages grew 5 B each (true-or-false 274,386 → 274,391 of
  274,432; applied-practice 302,999 → 303,004), not traced to a chunk; every other route identical.
  `/runs/…f1a1` 186,634 B is over its 179 KB before and after.
- Not measured: a real phone, Safari, a screen reader.

## Step 7 (2026-12-01): the secret game

Built and recorded in its own file, docs/decisions/0278: `/dino` (the game) and the landing's
secret link, three presses of the dino within 2.5 s, as planned in step 6 above. One change to this
block: `DinoStage` counts the presses by the click's own timestamp and shows the yellow link under
the stage in a polite live region.
