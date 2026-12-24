# 0359 — The meaning and example in the learner's files, and the word list as a CSV download

2026-12-24, feature factory run on `factory/voc-014-word-extras-exports`, built to the spec in
`.factory/voc-014-word-extras-exports/spec.md`. Card VOC-014 (#438), acceptance lines 1–3; line 4
(the privacy line and `VOCAB_EXTRAS_MODE`) is the owner's and stays open, so the commit says
`Refs #438`. Follows 0346 ("Decision 4", "VOC-013 closed with a remainder"). No migration, no
dependency, no entitlement change. The owner merges it: it changes `lib/accountExport.ts`.

## What was built

- **Notebook .txt** (`lib/notebook/textFile.ts`). A word's lines are the head line, the sentence,
  `Meaning: …`, `Example: "…"`, then the note; each only when the word has it, so a word with
  neither reads as before. Labels follow the saved language (Meaning / Значение, Example / Пример).
  The sources are not written. The on-screen notebook is untouched.
- **Data export** (`lib/accountExport.ts`). Every vocabulary row gains `meaning`, `meaning_source`,
  `example`, `example_source` after `translation_source`, each `null` when absent (`?? null`, so a
  reply without the keys still writes all four). `EXPORT_FORMAT_VERSION` 21 → 22.
- **Studio "Download CSV"** (`CourseWordsSection.tsx`, `app/api/studio/course-words/export/route.ts`).
  A button after "Import file", outside the `WriteArea`, shown only while `counts.all > 0`. It
  fetches the whole list (never the search or the filter), saves the blob under the
  Content-Disposition filename, reads "Downloading…" and is disabled while it waits, and shows the
  toast "Could not download the words. Try again." on any failure.
- **The file** (`lib/courseWords/wordsCsv.ts`): BOM, header `phrase,translation,note,meaning,example`,
  CRLF between records, a cell quoted only when it holds `,` `"` CR or LF, `""` inside, null as
  an empty cell. Filename `<slug>-words-<UTC date>.csv`, or `course-words-<date>.csv`.
- **The read** (`lib/courseWords/collectWordPages.ts`): page 1 of `studio_course_words_page` (139)
  under the caller's session, then pages 2..N with at most 4 in flight; a refusal on any page is
  relayed by code (`forbidden` → 403 through `refusalStatus`); a transport error or a reply that is
  not a page fails the whole read (500, never a partial file, 0250); rows de-duplicated by id in
  page order.

## Decided unattended

1. **The .txt order is sentence, meaning, example, note; the example is quoted like the sentence.**
   (Spec assumption.) A meaning with its own line breaks keeps them, indented like a note's, so a
   stray newline cannot break the file's layout; the example is one line like the sentence.
2. **Format version 22.** Four new fields are a shape change, as VOC-004's one field was (21).
3. **A refusal on a later page is relayed too**, not turned into a 500. The spec says "a refusal is
   relayed" and "if any page fails, 500"; a page that answers `forbidden` mid-read (an editor
   removed during the download) is still a refusal, and 403 says so more truly than 500. Either
   way no file is written.
4. **The CSV writer does not quote a cell for a leading `'`, `=` or a `;`.** Values are written as
   stored (spec), so a re-import is exact. Formula escaping is out of scope: only the course's
   editors write the list.
5. **The leading-apostrophe case is tested in a translation and a note, not a phrase.** Every write
   path passes the phrase through `vocabPhrase` (lib/vocabulary/phrase.ts → `collapseAndTrimPhrase`,
   whose `LEAD` pattern strips a leading `'`), so a stored phrase never starts with one; the import
   parser applies the same function, which is why a phrase cell `'cause` would read back as
   `cause`. The same holds for a phrase ending in `"`. A round-trip test over such a phrase would
   test a value the list cannot hold.
6. **The filename's slug must be letters, digits, `-` and `_`** (`SAFE_SLUG` in wordsCsv.ts), else
   the fallback name. Slugs are kebab-case (`LESSON_SLUG_RE`), so this only guards the header.
7. **No trailing CRLF after the last record**: the spec says "CRLF between records", and RFC 4180
   allows either; the import parser reads both.
8. **A course with no words still downloads a header-only file from the route** (measured: 200 and
   the header). The button is hidden then, so only a direct request sees it.
9. **The busy state is a label swap on the same button** ("Downloading…", `disabled`), with no
   spinner, so the row's width barely moves.

## Measured

On the local stack (`http://127.0.0.1:54321`), `npm run dev` on the local keys, a scratch Edge
drive:

- Line 3: `scripts/validate-course-file.ts` on a scratch course `voc014-words-smoke` (one lesson,
  three words, two with a meaning and an example, one with neither) printed "valid"; then
  `scripts/import-lesson.ts` without `--env-file`, on the local URL and service key, printed
  "added: 3". `psql` read back: `by the way | кстати, между прочим | … | used to add something,
  often off topic | By the way, did you call "Mum"?`, `on second thought | … | after thinking again
  | On second thought, I'll stay home.`, `declutter | разобрать хлам | 'cause less is more | |`.
- Line 2 as `staff-admin@example.com` on that course: the download was
  `voc014-words-smoke-words-2026-12-24.csv`, first bytes `ef bb bf`, 3 CRLFs (4 records); the same
  file imported back previewed "0 new | 0 changed | 3 unchanged | 0 refused" (the "brought back"
  line shows only when it is above 0). A second scratch course of 130 words (3 pages), searched to
  "Showing 1 of 130", downloaded 131 records with the header and re-imported as "0 new | 0 changed |
  130 unchanged | 0 refused". The route: 400 for a bad id, 200 `text/csv; charset=utf-8`,
  `no-store`, 403 for the teacher on a course she does not edit, 401 signed out. With the response
  held 2.5 s the button read "Downloading…" and was disabled; with a forced 500 the toast showed
  and no download fired.
- `npm run viewport360` at `--width=360` and `--width=1280` with `--expect="Download CSV"`: 360/360
  and 1280/1280; the teacher's empty `play-006-smoke` with `--expect="No words yet"`: 360/360 and
  1280/1280, no Download button.

## Revisit if

- A list grows past the import's 10,000-row cap often: then the download needs a size note or a
  dedicated read.
- The partner's Excel opens the file as one column often enough that a `;` variant earns its place.
- A course's editors stop being trusted with formula-like text (formula escaping would then be
  needed, at the cost of the exact round trip).
