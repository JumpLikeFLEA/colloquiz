# 0294 — B1+ as a course level

Owner, 2026-12-07. Ad hoc, no card.

## Context

`courses.level` accepted the six CEFR levels A1 to C2 (migration 042,
`courses_level_check`; `lib/courseLevels.ts`). On 2026-12-07 the partner's
platform scripts for four courses gave their level as "B1+": Don't Be Like a
GTA 6 NPC, Explain Your Job to Grandma, Houston We Have a Problem and
Pineapple on Pizza. `scripts/validate-course-file.ts` refused them
(`Invalid option: expected one of "A1"|"A2"|"B1"|"B2"|"C1"|"C2"`), and they
were imported as B1 that day.

Owner: "The gap between B1 and B2 is too big."

## Options

1. **Keep CEFR only, store B1+ courses as B1 (or B2).** Nothing changes.
   But the catalogue, the course page and the level filter would then
   disagree with the course description and the partner's own label.
2. **Add B1+ as a level value.** One more value in the CHECK and in the
   lists that copy it. No new column, no data migration.
3. **A separate "plus" flag beside the level.** More schema for one value,
   and every reader would have to combine two fields.

## Decision

Option 2. The level list is now `A1, A2, B1, B1+, B2, C1, C2`, in that
ascending order.

- **Database:** migration 122.
  - It widens `courses_level_check` and `course_imports_level_check`.
  - It re-emits `create_course` (from 082), `update_course` (from 083) and
    `course_import_create` (from 103), changing only their level lists.
  - Verify: `supabase/verify/122_level_b1_plus.sql`. Each B1+ acceptance sits
    beside a refusal of `'B1 +'` or `'b1+'` and beside a B1 or B2 control.
- **TypeScript:** `CEFR_LEVELS` gains `"B1+"`. Every reader takes it from
  there:
  - the course-file schema;
  - the Studio level selects (course editor, New course, import form);
  - the admin API routes;
  - the catalogue chips.
- **Catalogue URL:** `serializeSelection` now encodes level values. Written
  raw, `level=B1+` reads back as `"B1 "`, because `+` is a space in a query
  string, and the pick would be dropped. It is now `level=B1%2B`
  (`lib/catalogueFilter.test.ts`, "round-trips B1+").
- **Voice AI analysis:** a B1+ course is pitched at B1 (`analysisLevel`).
  - The instructions are written and benched for A2, B1 and B2 only
    (0261 Decision 7).
  - B1 is the lenient side, so B2's stricter error bar never meets a B1+
    learner.
  - No prompt changed.
- **Course drafting prompt:** `prompts/draft-lesson.md` lists B1+.
- **The four courses** above are set to B1+ in their course files and
  re-imported. Only `courses.level` changes; no new lesson versions.

**Not changed:**
- The onboarding quiz. It asks its own A2/B1 question and routes to named
  courses; it only displays a course's level.
- `scripts/board/backlog.mjs`'s historical acceptance line about "A1..C2".

## Revisit if

- Other "plus" levels are wanted (A2+, B2+). Then a plus flag or a sortable
  numeric scale may beat adding one value at a time.
- The voice analysis gets a B1+ instruction of its own, after a bench.
