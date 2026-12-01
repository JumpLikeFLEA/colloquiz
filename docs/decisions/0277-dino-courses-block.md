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

## Revisit if

- A course needs more than five lines in the block, or the partner wants a phrase in Russian too.
- The importer (CNT-018) should draft phrases: that is its own card.
