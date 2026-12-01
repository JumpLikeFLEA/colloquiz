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
