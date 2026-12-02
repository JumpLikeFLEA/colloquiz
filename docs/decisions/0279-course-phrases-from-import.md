# 0279 — Signature phrases come from the import; the course import is a project skill

Date: 2026-12-02. Ad hoc, no board card. Owner's request in chat, in four messages:

1. "Remove the manual step and write 2-3 phrases from each course automatically. New courses are
   processed during the import. If there is anything in the table right now, you can delete it."
2. One gate at publish was considered, then dropped.
3. "Increase the phrase limit to 4-5."
4. "Most of the courses will be imported through the chat/terminal session, we can save some API
   calls. Add phrases creation to the import, wrap course import processing into a new project
   skill."

REVISES 0277 Decisions 1 (count, write path) and 2 (the Studio section).

## Context

0277 gave each course up to five "signature phrases", typed by an author in a Studio section and
saved by `set_course_phrases` (117). The landing's talking dino and the dino game (0278) read them.
The owner does not want them typed. Courses mostly arrive through a chat or terminal session: the
partner's platform DOCX is converted by a local script, or a PDF is drafted with
`prompts/draft-lesson.md`. Either way the result is a course file, which `scripts/import-lesson.ts`
imports as drafts. The session that writes the course file has read the whole course. Writing the
phrases there costs no API call. A second model call (at publish, or as its own import step) would
re-read material the session already holds.

## Options considered

- **Generate at publish (one "phrasing gate").** This covers every course, imported or built by
  hand, and would add a Claude call to each publish. The publish route would have to fail or
  degrade when the call fails, and run locally without a key. The owner proposed it, then chose
  the import, to save calls.
- **A separate generation call in the import.** This spends a call the session doesn't need.
- **Chosen: the import writes them.** The session writes them into the course file. The in-app
  import (CNT-018) writes them in its existing plan call.

## Decisions

1. **4–5 phrases per course**, each `{ text ≤ 80, one line; chip ≤ 24 }`, with no text twice
   (case aside). Five is the table's position cap (117). The chip stays required. The game only
   takes pickups of 24 characters or fewer (0278 D2), so a longer line needs a short form, and the
   writer always supplies one.
2. **The table stays; the manual write path goes.** `course_phrases` (117) already has the shape
   and the public read path (RLS through `courses`, one embed in `getPublishedCourses`), so a
   column would re-create it. Migration 118:
   - drops `set_course_phrases`;
   - deletes the existing rows (owner: "you can delete it"), only on the first apply, guarded by
     the old function still existing;
   - adds `replace_course_phrases(course, phrases)`, `service_role` only, with 4–5 items and 117's
     checks. It locks the course row, then deletes and inserts in one transaction.

   083's guard count goes from 51 to 50: the new function has no user, so it has nothing to guard.
   `supabase/verify/117_course_phrases.sql` is retired, and its read-path checks move into 118's
   verify.
3. **The course file carries them.** `CourseFileSchema.phrases` is optional and uses
   `CoursePhrasesFileSchema` (lib/coursePhrases/phrases.ts), the AUTH-028 `topics` pattern. When
   the field is present, `import-lesson.ts` replaces the course's phrases after the course is
   written. When it is absent, the phrases are left untouched, so an old file never wipes them.
   `validate-course-file.ts` checks the field offline. It prints the phrases, or warns when there
   are none.
4. **The backfill path is `import-lesson.ts --phrases-only`.** It takes a `{ slug, phrases }` file
   or a whole course file and writes only the phrases, to a course that already exists. No
   metadata, lesson or version is written, so Studio edits are never at risk. The session reads
   what learners see through `scripts/course-text.ts <slug>`, which is read-only and prints each
   lesson's published version, else its latest. Its text walker is `lib/coursePhrases/sourceText.ts`,
   pure and generic over the block union, with explanations left out. `--list` prints every course
   with its phrase count.
5. **In-app import (CNT-018).** `plan-v3.md` is `plan-v2.md` plus `phrases`, and
   `IMPORT_PROMPT_VERSION` is `course-import-v3`. The system, lesson and repair prompts are still
   v2. `PlanSchema.phrases` is read leniently (`z.unknown()`): a missing or bad list never fails a
   plan or costs a repair turn. `planPhrases()` checks the list at commit. Valid phrases ride on
   the commit, and `server.ts` writes them after `course_import_commit` succeeds. A refusal there
   is logged and does not fail an import that is already stored. Invalid or missing phrases become
   a course-level QA flag. `plan-v2.md` stays on disk for the rows stamped v2.
6. **Studio shows them read-only.** `CoursePhrasesCard` (a Server Component) replaces the editor.
   It lists the lines and chips, or "None yet…". The Studio Guide article now says the phrases are
   written at import. `app/api/studio/course-phrases` is removed.
7. **The procedure is a project skill**, `.claude/skills/import-course/SKILL.md`. Its steps:
   - the source goes through the platform-DOCX converter, or a PDF is drafted with
     `draft-lesson.md`;
   - the course metadata is written;
   - the phrases are written, with the rules above;
   - the file is validated;
   - the import runs locally first;
   - on hosted, a dry run comes first, and the write happens only on the owner's word;
   - a report;
   - the backfill path.

   `authored/` and its converters are gitignored. The skill names them and stops when one is
   missing.
8. **A course built by hand in Studio gets no phrases** until a session backfills it. It then
   stays out of the dino block, the same as a course with none today. The Studio card says so.

## Evidence

- Local stack (`supabase_db_colloquiz`):
  - 118 applied twice, exit 0. The second apply printed "function set_course_phrases … does not
    exist, skipping".
  - The 11 old rows went to 0.
  - `supabase/verify/118_course_phrases_from_import.sql` printed `118 PASS` with 21 checks. Each
    refusal (3 and 6 items, a duplicate, 81 characters, a 25-character chip, a missing chip, a line
    break, an unknown course) sits beside the 5-item and 4-item writes and the 80-character
    boundary.
  - Also in that script: `authenticated` and `anon` EXECUTE denied, the table INSERT denied, a
    draft's phrases hidden from anon, a published course's readable.
  - `supabase/verify/083_seat_freeze.sql` prints `TCH-008 PASS … (126 asserted cells)` with the
    guarded count at 50.
- `npx vitest run lib/courseImport lib/coursePhrases lib/lessons`: 27 files, 421 tests passed.
  (Run from PowerShell. In this session's Bash sandbox every vitest file failed at its first
  `describe` with "Cannot read properties of undefined (reading 'config')", including on the
  stashed tree, so the failure is not from this change.)
- Importer, local stack:
  - `--phrases-only` with 3 phrases: refused before any read ("a course has 4 to 5 phrases"),
    exit 1.
  - Dry run: phrases printed, 0 rows written.
  - Write: "Phrases applied: 5".
  - An unknown slug: refused, exit 1.
  - `lesson_versions` was 16 before and 16 after.
- A whole-file import of a scratch course with 4 phrases: "Phrases applied: 4". The re-import
  without `phrases` left the 4 in place. The scratch course was deleted.
- `scripts/seed-local-fixtures.ts`: "Course phrases: future-imperfect", 5 rows.
- `npm run check` exit 0. `npm test`: 263 files, 3098 tests passed. A first run made while the e2e
  build was going had 1 failure, `LessonStrip.contents.test.tsx` "at xl a signed-in learner's rail…".
  It passed alone (18/18) and on the re-run. This is the load case `vitest.config.mts` describes.
- `npm run e2e -- e2e/dinoGame.spec.ts`: 10 passed, run alone. The first run, made while the full
  vitest suite was running, failed WebKit's "three presses within 2.5 s" once (9 passed).
- The Studio card at 360px is measured in `docs/ui-decisions.md` (2026-12-02 entry).
- Hosted, through the hosted-apply gate (owner's "Proceed", 2026-12-02; the DELETE was the owner's
  word in chat):
  - Print rule re-checked: latest migration 117, `delete_my_account` in 112.
  - Probe before: latest 117, `set_course_phrases` present, `replace_course_phrases` absent,
    `course_phrases` 2 rows (no-way's two typed lines), guarded functions 51.
  - `db query --linked -f supabase/migrations/118_course_phrases_from_import.sql` exit 0, then
    `migration repair --status applied 118 --linked`: "Repaired migration history: [118] => applied".
  - Probe after: latest 118, `set_course_phrases` gone, `replace_course_phrases` present with the new
    body, `service_role` EXECUTE true, `authenticated` false, rows 0, guarded functions 50.
  - `db query --linked -f supabase/verify/118_course_phrases_from_import.sql` exit 0. The CLI prints
    no NOTICE lines; a raised `118 FAIL` exits 1, probed with a one-line DO block. Afterwards
    `verify-118-%` courses 0 and `course_phrases` 0.
- Backfill on hosted, after the owner's OK on the lines. The seven published, listed courses were
  read with `scripts/course-text.ts`, mostly through their voice tasks' "Listen for" lists, the
  author's own target expressions. Each was written with `import-lesson.ts --phrases-only`:
  "Phrases applied" 5 for no-way, fine-thanks-and-you, whats-the-word, tricky-pairs, groundhog-day
  and can-men-and-women-be-friends, and 4 for songs-enjoy-the-silence. `course-text.ts --list` then
  showed the same counts. The 8 draft courses (plus `test`) have none yet.

## Revisit if

- An author wants to change a course's lines in Studio. That means a write path with a user again,
  guarded by `_studio_can_write`, which is 117's design.
- Courses built by hand in Studio become common enough that the backfill is a chore. Then
  generating at publish (Option 1) earns its call.
- The dino block wants more than five lines a course.
