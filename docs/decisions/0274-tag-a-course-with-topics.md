# 0274 — Tagging a course with topics (AUTH-028)

Context: 0271 (owner, 2026-11-30) lets whoever can edit a course pick its topics; 116 (0272)
holds the tables and `set_course_topics` / `_apply_course_topics`. This card is the UI and the
course-file path.

## Decisions

1. **Studio section.** A "Topics" card on the course page, outside `CourseDetailView`, wrapped in
   its own `WriteArea` (a lapsed seat sees it disabled). One native checkbox per active topic in
   position order, labelled "English · Русский", an explicit "Save topics" button (disabled until
   something changed), saved by `/api/studio/course-topics` -> `set_course_topics`. Retired topics
   the course has are listed read-only; saving never removes them (the SQL guarantees it). With no
   active topic the card says who can add them (the Topics page link text depends on
   `can_manage_topics()`). A failed read hides the card rather than showing an empty list.
2. **Course file.** `topics` is optional, `LESSON_SLUG_RE` strings, unique, no length cap. The
   schema is shape-only; existence is checked online.
3. **Importer checks before it writes.** The card said "after the course row is written". The
   importer also reads `topics` before any write and fails on an unknown or retired code, so a bad
   code leaves nothing half-imported (a dry run catches it too). The write step still calls
   `_apply_course_topics`, which re-checks, and the same pure `applyImportTopics` reports a refusal
   with the active codes. Absent `topics` calls nothing.
4. **Not touched:** `lib/courseImport` and `prompts/course-import` (the PDF/DOCX pipeline does not
   read the field); `authored/courses/*.json` (tagging existing courses is editorial work, in Studio).

## Revisit if

The PDF/DOCX pipeline should suggest topics (proposed separately), or tagging needs to be
forced before publish (today topics are optional).
