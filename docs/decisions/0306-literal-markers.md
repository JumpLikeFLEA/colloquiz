# 0306 — Formatting written as text (`{A}…{/A}`) in lessons

Owner, 2026-12-10: find every place where formatting shows as text, and fix it.

## What was found

- **Course files** (`authored/courses/*.json`, gitignored): 369 strings in 17 files: 351 in tip
  callouts, and in `new-year-new-me` 9 gap prompts, 8 self-check prompts and 1 ordering prompt. Tags:
  `{B}` 1362, `{A}` 384, `{Em}` 106, `{EN}` 14, all closed, none nested. Searched for and not found:
  `**`, `__`, `*x*`, `_x_`, backticks, HTML tags, `[A]`, Markdown links and headings, `~~`, HTML
  entities.
- **Hosted** (`scripts/fix-literal-markers.ts`, dry run, 2026-12-10: 34 courses, 292 lessons, 292
  versions): nothing live. One unpublished course has them, `being-human-is-hard`: 5 lessons, 24
  texts.
- The other 16 courses had already been corrected: their older versions hold the tags, the latest
  ones hold real marks and have `source = 'editor'`, so a re-import skips them without `--adopt`.

**Cause.** The partner's platform scripts write highlights as `{A}…{/A}`, and the converter
(`authored/courses/platform-docx.gen/main.mjs`) copied them as text.

## Decisions

1. **The tags are the Studio buttons:** A and B the two highlights, Em emphasis, EN an English span.
   `{B}` is Highlight B, not bold.
2. **An inline field gets marks; a plain string (an exercise prompt) loses the tags.** A prompt can't
   hold marks, and its instruction is semibold anyway (0305).
3. **Nothing is guessed.** An unknown, unclosed or crossed tag, or A over B, is an error naming the
   text (`lib/lessons/literalMarkers.ts`).
4. **The import refuses them:** `validate-course-file.ts` and `import-lesson.ts` fail on a tag, and the
   converter turns them into marks. It now runs under `npx tsx`, since it imports a `.ts` module.
5. **The database is corrected in place, not re-imported.** `scripts/fix-literal-markers.ts` converts
   each lesson's latest version and appends it as a new draft, keeping that version's `source`, so
   Studio edits survive and stay protected from a later import. It never publishes. Dry run by
   default; `--apply` on hosted is the owner's call.

## Verified

- Course files: after the fix the scan finds 0 (an unfixed copy still fails validation with 19
  issues); comparing each file before and after with the tags removed shows no other change; every
  file validates; re-converting the zombie script gives lessons identical to the corrected file.
- The script on the local stack, scratch course: an edited draft keeps its edit and its
  `source = 'editor'`; a second run writes nothing; an unclosed tag is refused; the live version is
  untouched.

## Applied to hosted (2026-12-10, on the owner's word)

`--course=being-human-is-hard --apply`: 5 new draft versions, nothing published. The dry run over every
course afterwards: 34 courses, 292 lessons, 0 texts with tags in a live or latest version. The earlier
versions keep theirs (`lesson_versions` is append-only).

## Revisit if

A course imported in Studio (`lib/courseImport/`) shows the tags. That path has no such check: its
prompt says never to write markup, and this was not tested.
