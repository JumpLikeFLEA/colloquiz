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
