# 0337 — Studio: a course's word list (AUTH-031)

Date: 2026-12-20. Card: AUTH-031 (#423). Builds on 0331 (input 5) and 0332 (section 1,
`course_words`). Migration 139, verify script `supabase/verify/139_studio_course_words.sql`.

## Context

CNT-022 (migration 137) gave each course a word list, `course_words`, written only by the
course-file import (`replace_course_words`, service role). Import sessions draft every
translation; the partner's job is to check them in Studio. A list may hold thousands of words,
so Studio must page, search and filter on the server and never load it whole.

## Decisions

Approved by the owner at the plan review (2026-12-20), with three additions:

1. **A word may have no translation (1A).** `course_words.translation` loses NOT NULL; the 1–100
   CHECK stays. The course-file import still requires a translation; Studio may leave it empty.
   `_vocab_lookup` skips a word with no translation, so the learner falls through to the cache
   and the AI call. Rejected: (B) "missing" meaning "not checked", (C) no such filter.
2. **Filters: all, "Missing translation" (translation IS NULL) and "Not checked yet" (edited_at
   IS NULL)** (owner's addition 1). "Not checked yet" is the one the partner will use most.
3. **Deleting a word in Studio leaves a tombstone (2A).** `course_words.deleted_at`; the delete
   also sets `edited_at`, so 137's merge rule (an edited word is never written by a course file)
   already keeps it deleted. `replace_course_words` is re-emitted only to count such words apart
   (`skipped_deleted`) and to leave them out of `missing_from_file` and `total`. A Studio import
   or a manual add of the same phrase brings it back (owner's addition 2). Rejected: a hard
   delete, which a course-file re-import would undo.
4. **A Studio import writes the accepted rows and skips the refused ones**, which the preview
   lists with their reason; at most 10,000 rows per file. Rejected: refusing the whole file for
   one bad row, as the course-file import does (that one is a maintainer's tool; this is the
   partner's).
5. **A Studio import overwrites words edited in Studio, and sets `edited_at` only on rows it adds,
   brings back or actually changes** (owner's addition 3), so re-importing an unchanged file does
   not mark every word checked.

Decided unattended during the work (each recorded here, none changes the deliverable's shape):

6. **In a Studio import, an empty translation or note keeps the word's current one.** Otherwise a
   file of phrases alone would wipe every translation it touched. Clearing is done by editing a
   word.
7. **Saving a word, even unchanged, marks it checked**, and the row's tick does exactly that for a
   word with a translation. Without it, a correct draft could only be checked by editing it.
8. **A word added in Studio (manually or by import) is checked at once** (`edited_at` set): it was
   written by the partner, and a course-file re-import must not overwrite it.
9. **Reading the list needs the editor only, not an active seat** (0155: a lapse freezes writes,
   not reads). The read answers `can_write` so the client could tell; the layout's write lock
   already disables the controls.
10. **Search is a case-insensitive substring of phrase or translation, by `position()`**, not
    `LIKE`, so a typed `%` or `_` is literal; no trigram index. Measured on the local stack with
    5,000 words in one course: the page RPC took 23.4 ms (first page), 29.7 ms (a search) and
    18.6 ms (page 96 of "Not checked yet"). Revisit with an index if a course passes ~50,000
    words.
11. **The file is parsed in the browser** (`lib/courseWords/wordsTable.ts`): RFC 4180 quoting, a
    tab, `;` or `,` guessed from the first line (Excel in a Russian locale saves "CSV" with `;`),
    an optional `phrase` header, and each row's line number kept so the preview can name it. The
    SQL decides every refusal. No npm dependency.
12. **The card's search, filter and page are local state, not in the URL**: the course page holds
    many sections, and a URL-driven list would re-render all of them on every page turn.

13. **"Mark this page checked" (owner, 2026-12-20: built in this session, no new card; migration
    140).** One write, `studio_course_words_mark_checked(course, ids[])`, editor and active seat,
    at most 100 ids (a page is 50). It sets `edited_at` only on words of that course that are
    live, not checked yet and have a translation; anything else in the list is ignored, not an
    error, since the page may have changed under her. A word without a translation stays under
    "Missing translation": checked means its translation was read and is right. The button sits
    under the list, above the arrows (read, mark, turn the page), says how many it marks, and
    asks once in an `AlertDialog`. Rejected: marking every word matching the filter in one call
    (thousands of words she hasn't read).

## Consequences

- Every write RPC (`studio_course_word_add`, `_update`, `_delete`, `studio_course_words_import`)
  checks `can_edit_course` and `_studio_can_write`; the verify script shows a lapsed seat refused
  beside an active seat's write for each.
- `course_words` still has no grant to `anon` or `authenticated`; Studio reaches it only through
  the SECURITY DEFINER functions.

## What would make us revisit

- A course list large enough that the page RPC passes ~200 ms: add a `pg_trgm` index (a schema
  decision).
- Learners' saved words wanting to follow a corrected list translation: today a saved word keeps
  its translation (owner, 2026-12-18, CNT-022 plan review D).
