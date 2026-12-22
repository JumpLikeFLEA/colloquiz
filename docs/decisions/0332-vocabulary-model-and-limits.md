# 0332 — Vocabulary and the Quiz: the model, the word rule, the move of own notes, the limits

2026-12-18, VOC-001 (#417), `type:decision`. Drafted by Claude Code, reviewed by the owner in
the session, who made the three open calls and seven changes (below) and said to commit. Nothing
in the VOC epic starts until the owner signs off in a comment on #417 (its acceptance). Builds
on 0331 and changes none of its inputs or rulings; where this file says "0331 n" it means that
ruling.

Read with: 0331 (scope), 0235/0236/0238 (the notebook, `phrase_key`), 0241 (own notes),
0246 (signed-in saving only), 0253/0254 (`selectionPhrase`), 0244 (the teacher's scope),
0319 (the cron sweep pattern).

## Owner's calls on the draft (2026-12-18)

1. **Cost** is estimated at Claude Haiku 5.5's prices, as the owner gave them ($0.10 input,
   $0.50 output per million tokens), and stays an estimate; VOC-003's benchmark measures it
   (section 5.3).
2. **Translations: 50 per learner per rolling 24 hours.** Only a call that reaches the provider
   claims; a course-list or cache hit is free (5.2).
3. **Speech is capped too**: 50 per learner per rolling 24 hours, through `vocab_ai_claims` with
   `kind = 'speech'`. Only a clip actually generated claims; a phrase already voiced costs
   nothing (5.4).
4. **A duplicate own note**: if the learner's existing word has no note, the own note's note is
   copied onto it; otherwise it is skipped as drafted (4.3).
5. **`vocab_ai_claims`**: rows older than 48 hours are deleted by the cron sweep, and
   `delete_my_account` deletes the learner's rows explicitly (section 1).
6. **The parity test fails**, never passes, when the marked block is missing or empty (section 3).
7. **The cache below PostgreSQL 15**: a unique index on `COALESCE` of the nullable column
   replaces `NULLS NOT DISTINCT` (section 1).

## 1. Tables (VOC-002 unless named)

All four have RLS on and `REVOKE ALL ... FROM PUBLIC, anon, authenticated`; the only grant is
the one listed. Every write goes through a SECURITY DEFINER RPC (section 2).

### `vocab_words` — the learner's words

| column | type | rule |
|---|---|---|
| `id` | uuid PK | `gen_random_uuid()` |
| `user_id` | uuid NOT NULL | `profiles(id) ON DELETE CASCADE`; profiles survive erasure, so `delete_my_account` deletes explicitly |
| `phrase` | text NOT NULL | the word rule (section 3), or an imported long note (below) |
| `phrase_key` | text GENERATED STORED | migration 112's expression, verbatim (`lib/notebook/phraseKey.ts` mirrors it) |
| `fits_rule` | boolean GENERATED STORED | `vocab_phrase_error(phrase) IS NULL` |
| `translation` | text NULL | 1–100 characters |
| `translation_source` | text NULL | `author` / `ai` / `learner`; NULL exactly when `translation` is NULL |
| `note` | text NULL | 1–500 characters (0331 ruling 1) |
| `context` | text NULL | the lesson sentence, 1–400 characters; NULL for imported notes |
| `course_id`, `lesson_id` | uuid NULL | `ON DELETE SET NULL`: a deleted course never deletes a learner's word |
| `course_title`, `lesson_title` | text NULL | titles at write time (the 112 precedent: a join alone loses the name once the lesson is unreadable) |
| `box` | smallint NOT NULL DEFAULT 0 | `CHECK (box BETWEEN 0 AND 5)`; VOC-011 may widen it (a non-destructive CHECK change) |
| `box_changed_at` | timestamptz NULL | when `box` last changed; NULL until then (0331 ruling 13) |
| `audio_key` | text NULL | the storage path from `vocab_audio`, written only by VOC-004's job |
| `source_entry_id` | uuid NULL UNIQUE | the `notebook_entries.id` an imported own note came from; no FK (the notebook row may go later) |
| `created_at`, `updated_at` | timestamptz NOT NULL | `now()` |

Constraints:
- `UNIQUE (user_id, phrase_key)`: one word per phrase per learner (VOC-002's "returns the
  existing word").
- `CHECK (fits_rule OR (source_entry_id IS NOT NULL AND char_length(phrase) BETWEEN 1 AND 200))`:
  only an imported own note may break the word rule, and only up to the own-note limit it was
  written under (112).
- Index `(user_id, created_at DESC, id)` for paging.
- Grant: `SELECT` to authenticated; policy "owner read" `USING (user_id = (SELECT auth.uid()))`.
  No teacher policy: Vocabulary is private (0331 D).

Why `fits_rule` is stored rather than computed at read time: the Quiz filter, the mode minimums
(VOC-007) and the "not in the Quiz" mark (VOC-006) all ask the same question, and one stored
answer means they cannot disagree.

### `vocab_ai_claims` — the per-learner cap's counter

`(id bigint identity PK, user_id uuid NOT NULL → profiles ON DELETE CASCADE, kind text CHECK
(kind IN ('translation', 'speech')), claimed_at timestamptz NOT NULL DEFAULT now())`, index
`(user_id, kind, claimed_at DESC)`. No grant. Rows older than 48 hours are deleted by the cron
sweep (VOC-003's, the 0319 pattern); the cap reads only the last 24 hours, so the margin is
harmless. Profiles survive erasure, so the cascade never fires: `delete_my_account` deletes the
learner's rows explicitly (VOC-002, beside `vocab_words`).

Why a table of its own: the cap cannot count on `vocab_words` (deleting and re-adding a word
would reset it) and must not count on the ledger or the cache, which carry no user id (VOC-003's
acceptance). This is the `writing_checks` shape (129), cut down to what the count needs.

### `vocab_translations` — the translation cache (no user id)

`(phrase_key text NOT NULL, lesson_id uuid NULL → lessons ON DELETE CASCADE, translation text
NOT NULL 1–100, model text NOT NULL, created_at)`, `UNIQUE NULLS NOT DISTINCT (phrase_key,
lesson_id)`. Keyed by lesson because the translation is for the meaning in that lesson's
sentence (0331 input 3); a fix or a note with no lesson keys on NULL. No grant. Written only by
`vocab_fill_translation` (service role). `NULLS NOT DISTINCT` needs PostgreSQL 15+; local is
17.6 (`show server_version`, this session); hosted is re-derived at VOC-002's gate item 3. If
hosted is below 15, the constraint is instead a unique index on `(phrase_key,
COALESCE(lesson_id, '00000000-0000-0000-0000-000000000000'::uuid))`, and `vocab_fill_translation`'s
upsert names that index's expression as its conflict target. No lesson has the nil uuid
(`gen_random_uuid()` never returns it), so the two forms admit the same rows.

### `vocab_audio` — one clip per phrase and voice, shared (VOC-002 creates, VOC-004 fills)

`(phrase_key text, voice text, path text NOT NULL, bytes integer NOT NULL, created_at)`, PK
`(phrase_key, voice)`. No user id, no grant. The bucket and its policies are VOC-004's (0331
ruling 16).

### `course_words` — the author's list (CNT-022)

`(id uuid PK, course_id uuid NOT NULL → courses ON DELETE CASCADE, phrase text NOT NULL,
phrase_key GENERATED (the same expression), translation text NOT NULL 1–100, note text NULL
1–500, updated_at)`, `UNIQUE (course_id, phrase_key)`, `CHECK (vocab_phrase_error(phrase) IS
NULL)`. No grant to anon or authenticated (0331 B). Written by `replace_course_words` (service
role) and AUTH-031's Studio RPCs.

**Amended by 0337 (AUTH-031, migration 139):** `translation` may be NULL (a Studio word not yet
translated; the course-file import still requires one), and a word deleted in Studio is kept as a
tombstone (`deleted_at`) that a course-file re-import skips.

**A re-import merges (owner, 2026-12-18, CNT-022 plan review; migration 137).** The table also
has `edited_at timestamptz NULL` (and `created_at`): NULL until a Studio write sets it, and
AUTH-031's RPCs set it. `replace_course_words(p_course_id, p_words, p_prune DEFAULT false,
p_dry_run DEFAULT false)` keeps the name the card uses, but it does not replace. A phrase_key
not yet in the course is added. An existing word is updated only while `edited_at` is NULL. A
word edited in Studio is skipped. A word missing from the file is kept. Deletion happens only
with `p_prune` (`--prune`), and it removes only the missing words never edited in Studio (decided
unattended at CNT-022: pruning must not undo the partner's Studio work either). `p_dry_run`
returns the same counts, added / updated / unchanged / skipped_edited / missing_from_file /
removed / total, and writes nothing. One bad word refuses the whole list before anything is
written. The options were a full replace (the 0279 pattern for phrases) and a merge. The merge
won because a re-import of the course file must never cost the partner her checked
translations. Revisit if Studio grows a "reset to the file" action.

**A saved word keeps the translation it got (owner, 2026-12-18, CNT-022 plan review).**
`_vocab_lookup` copies a list translation into `vocab_words` (`translation_source = 'author'`)
when the word is added. A later change to the course's list, by a re-import or in Studio, never
touches a learner's saved words; only the learner's own edit does. The learner's Vocabulary is
theirs, and a translation that changes under them would read as an error.

**The lookup reads the list first (CNT-022, migration 137).** `_vocab_lookup` returns the
course's own entry (`author`) for every origin, then the cache for a `lesson_text` word. Its
course is the word's course: `vocab_add` takes it from a lesson the learner can read, and
`vocab_add_from_fix` and `_vocab_import_own_notes` from the learner's own notebook entry. This
means a learner who can read one lesson of a course (a free sample of a paid one, say) can learn
that course's translation for a phrase they save. Assumed acceptable: it is one translation per
phrase the learner already has, never the list itself, and the list is not paid content.

## 2. Functions

Every learner RPC is SECURITY DEFINER, `SET search_path = public`, `REVOKE ... FROM PUBLIC,
anon`, `GRANT EXECUTE ... TO authenticated`, and answers `{ ok: true, ... }` or `{ ok: false,
error }` with `unauthenticated` when `auth.uid()` is NULL (the 112 shape). Every phrase arrives
already normalised by `lib/vocabulary/phrase.ts` (section 3); SQL trims with `_notebook_trim`
and checks the rule, nothing more.

| function | caller | does |
|---|---|---|
| `vocab_phrase_error(p text) RETURNS text` | none (IMMUTABLE helper, revoked) | NULL, or `empty` / `too_long` / `too_many_words` (section 3) |
| `vocab_word_limit() RETURNS int` | none | `SELECT 1000` (0331 ruling 6; the value of 112's `notebook_note_limit()`) |
| `vocab_ai_daily_limit() RETURNS int` | none | `SELECT 50`, per kind (section 5) |
| `_vocab_lookup(p_phrase_key, p_course, p_lesson) RETURNS (translation, source)` | none | VOC-002: the cache only. CNT-022 re-emits it with the course's own list first (0331 C). Other courses' lists are never read |
| `vocab_add(p_phrase text, p_context text, p_course uuid, p_lesson uuid, p_note text DEFAULT NULL) RETURNS jsonb` | authenticated | below |
| `vocab_add_from_fix(p_entry uuid, p_phrase text) RETURNS jsonb` | authenticated | below |
| `vocab_edit(p_word uuid, p_phrase text, p_translation text, p_note text) RETURNS jsonb` | authenticated | below |
| `vocab_delete(p_word uuid) RETURNS jsonb` | authenticated | deletes the caller's word; `not_found` otherwise |
| `vocab_set_box(p_word uuid, p_box smallint) RETURNS jsonb` | authenticated | `box` 0–5, sets `box_changed_at = now()` only when the value changes; `not_found`, `bad_box` |
| `my_vocabulary(p_course uuid[] DEFAULT NULL, p_quiz boolean DEFAULT false, p_before_created timestamptz DEFAULT NULL, p_before_id uuid DEFAULT NULL, p_limit int DEFAULT 50) RETURNS jsonb` | authenticated, SECURITY INVOKER | below |
| `vocab_claim(p_word uuid, p_kind text) RETURNS jsonb` | service_role | the cap (section 5): claims for the word's learner, or `{ ok: false, error: 'daily_cap', retry_at }` |
| `vocab_fill_translation(p_word uuid, p_translation text, p_model text) RETURNS jsonb` | service_role | VOC-003; built with two more parameters, the claim and the phrase key (0335 "Built" 3) |
| `vocab_fill_audio(p_phrase_key text, p_voice text, p_path text, p_bytes int) RETURNS jsonb` | service_role | VOC-004 |
| `_vocab_import_own_notes() RETURNS jsonb` | service_role | section 4 |
| `vocab_enforce_word_cap()` trigger | none | BEFORE INSERT on `vocab_words`, the 112 shape: advisory lock per user, `PT429` DETAIL `word_cap` at `vocab_word_limit()` |

**`vocab_add`.** Refuses a phrase failing the rule with its error, a note over 500 and a context
over 400 characters. `p_lesson` given: `can_read_lesson(p_lesson)` or `not_readable` (unknown and
unreadable read the same, as 112); the course is the lesson's, and a `p_course` that differs is
`not_readable`. `p_lesson` NULL: `p_course` must be NULL too and the context is dropped (the
notebook page's add form, if VOC-006 keeps one). If the caller already has this `phrase_key` it
returns `{ ok: true, id, existing: true, ... }` and changes nothing. Otherwise it fills the
translation from `_vocab_lookup` when there is one, inserts (the cap trigger may refuse), and
returns `{ ok: true, id, existing: false, translation, translation_source, audio_key,
needs_translation, needs_audio }`. The server then calls the provider only when `needs_*` is
true, after `vocab_claim` (VOC-003, VOC-004): never in SQL, never before the word is saved.

**`vocab_add_from_fix`.** The fix must be the caller's own `kind = 'fix'` row. `p_phrase` must
occur in its `correction`, compared on `phrase_key` (so "+" and highlighting inside a Better line
both pass, and nothing else does). The context is the correction, the course and lesson the
fix's. Otherwise as `vocab_add`.

**`vocab_edit`.** `p_phrase` and `p_note` replace the stored values (`notebook_edit_note`'s
behaviour). `p_translation`: NULL keeps the stored one; the stored text keeps its source; any
other non-empty text is stored with source `learner`; `''` clears it, so the sweep fills it
again. A changed phrase must pass the rule, except that an imported long note may be saved with
its phrase unchanged (so its note can be edited without shortening it). A changed `phrase_key`
that collides with another of the caller's words is `duplicate`. A changed phrase clears
`audio_key`, sets `box = 0`, and clears an `ai` or `author` translation (it was for the old
phrase) unless the same call gives a new one. Shortening a long note into the rule is what
brings it into the Quiz (VOC-006).

**`my_vocabulary`.** Newest first, keyset paged on `(created_at, id)`; `p_limit` clamped to
1–1000, so the Quiz reads its whole filter in one call (the cap is 1,000) and the notebook pages
by 50. `p_course` NULL is every word; an array is those courses (words with no course appear only
under "all"). `p_quiz = true` keeps only `fits_rule` words with a translation. Returns `{ words:
[{ id, phrase, translation, translation_source, note, context, course_id, course_title,
lesson_id, lesson_title, box, box_changed_at, audio_key, fits_rule, created_at }], next: {
created_at, id } | null, total }`, plus `courses: [{ course_id, title, count }]` on the first page
(no cursor) for the chips. `my_notebook()` is unchanged (0331 ruling 9).

**`vocab_fill_translation`.** Writes only while the word's `translation` is NULL, so a learner's
own translation survives a later sweep (VOC-003's test). Upserts the cache under the word's
`(phrase_key, lesson_id)`. `p_translation` NULL means the call failed: it releases that word's
newest unexpired translation claim (a failed call does not count, as a failed writing check does
not, 129) and leaves the word pending.

**`vocab_fill_audio`.** Inserts `vocab_audio` (on conflict nothing) and sets `audio_key` on every
word with that `phrase_key` whose `audio_key` is NULL.

## 3. The word rule

One definition, in `vocab_phrase_error` and `lib/vocabulary/phrase.ts`:

1. **Normalise (lib only).** Every write path (the Save chip, the typed form, "+" on a fix, the
   edit form) passes the text through `vocabPhrase()`, which is `selectionPhrase`'s trimming
   (0254: whole words, whitespace collapsed, edge quotes, brackets and dashes trimmed, a trailing
   `.` `,` `;` `:` trimmed, `? ! …` kept). `selectionPhrase`'s own return value is unchanged
   (0331 ruling 4). SQL does not repeat this: a phrase sent around the lib is only the caller's
   own data, and two rule implementations of trimming would be two to keep in step.
2. **Characters.** At most 40, counted as `char_length` counts them (code points, after
   `_notebook_trim`; `noteLength` in lib already matches this).
3. **Words.** Split on runs of whitespace (space, tab, LF, VT, FF, CR, U+00A0). A token counts as
   a word unless every character in it is punctuation from one fixed list: `- – — ― ‒ • · ▪ ◦ ‣ *
   " ' « » “ ” „ ‘ ’ ‚ ‹ › ` ( ) [ ] { } < > . , ; : ! ? … / & +`. At most 5 words, at least 1.
   Hyphens and apostrophes inside a token do not split it.
4. Errors, first that applies: no counted word `empty`; over 40 characters `too_long`; over 5
   words `too_many_words`. The chip's message is "Pick up to 5 words" for both of the last two
   (0331 input 1).

Why a fixed punctuation list rather than `[[:alpha:]]`: what PostgreSQL's character classes match
outside ASCII depends on the database's ctype. Local is `en_US.UTF-8` and `'Ёлка' ~
'^[[:alpha:]]+$'` is true there (this session); hosted is not probed (0331 ruling 17), and an
explicit list behaves the same under any locale and is trivial to mirror in TypeScript.

| input (as selected) | stored phrase | chars | words | result |
|---|---|---|---|---|
| `get rid of` | `get rid of` | 10 | 3 | saved |
| `I'd rather not` | `I'd rather not` | 14 | 3 | saved |
| `well-known` | `well-known` | 10 | 1 | saved |
| `break the ice.` | `break the ice` (full stop trimmed) | 13 | 3 | saved |
| `I would rather not do that` | — | 26 | 6 | `too_many_words` |
| `unquestionably indistinguishable outcomes` | — | 41 | 3 | `too_long` |
| `избавиться от` | `избавиться от` | 13 | 2 | saved (counted the same way) |
| `well — known` | `well — known` | 12 | 2 | saved (the dash is not a word) |
| `—` | — | — | 0 | `empty` |

The character counts are from `[...s].length` in Node, this session.

**Parity, proved once.** The cases live in one place: a marked `VALUES` block in VOC-002's
verify script (`-- vocab phrase cases: begin` / `end`), each row `(phrase, expected_error)`. The
verify script asserts `vocab_phrase_error` on every row; `lib/vocabulary/phrase.test.ts` reads
the same block from that file and asserts `phraseError` on every row. It fails, never passes,
when the file is missing, either marker is missing, or the block parses to zero rows (a check
over zero rows is no evidence); its positive control is a test that feeds the parser a block
with the markers and no rows, and one with the begin marker only, and expects both to throw.
It also fails if the block has fewer rows than the table above. One list, two implementations, both checked against it. No lib
test reads a verify file today (searched this session: `lib/voice/singleCheck.test.ts:5` and
`lib/payments/lava/handleDelivery.test.ts:29` only name theirs), so this is a new pattern; the
alternative, the same cases typed twice, is how the two lists drift.

## 4. Own notes move into Vocabulary

### 4.1 Readers and writers (the 0331 Phase 1 audit), and what each does now

| reader / writer | today | after the VOC cards | card |
|---|---|---|---|
| `notebook_add_note` (112:500) | adds an own note | EXECUTE revoked from authenticated; function kept | VOC-006 |
| `notebook_edit_note` (112:541) | edits one | revoked, kept | VOC-006 |
| `notebook_delete_entry` (112:573) | deletes a fix, an own note, merged said rows | unchanged (still deletes fixes); own rows are no longer shown, so never reached | — |
| `notebook_enforce_note_cap` / `notebook_note_limit` (112:108) | 1,000 own notes | dormant once inserts stop; Vocabulary's cap is `vocab_word_limit()` | VOC-002 |
| `my_notebook()` (112:630) | all entries and summaries | unchanged (0331 ruling 9); the page ignores own rows | — |
| `linked_student_notebook` (112:652) | excludes own rows already | unchanged here; loses said rows | VOC-012 |
| `delete_my_account` (latest 131) | deletes `notebook_entries` (131:565) | also deletes `vocab_words` and `vocab_ai_claims` | VOC-002 |
| `lib/notebook/parseNotebook.ts` | parses all kinds | unchanged | — |
| `lib/notebook/phrases.ts` | the Phrases tab's list | retired with the tab | VOC-006 |
| `lib/notebook/record.ts:32` | "notes saved" from own rows | "words saved" from `my_vocabulary`'s total | VOC-006 |
| `lib/notebook/readRows.ts:25`, `recordings.ts:24` | skip own rows | unchanged | — |
| `lib/notebook/textFile.ts:100` | own notes in the .txt | own rows dropped; a Vocabulary section from `my_vocabulary` | VOC-006 |
| `lib/accountExport.ts` | every notebook entry | unchanged, plus the learner's words with their notes | VOC-002 |
| `app/(english)/courses/.../selectionSaveAction.ts`, `lessonNoteAction.ts`, `NotebookStripButton.tsx` | call `notebook_add_note` / `_edit_note` | call `vocab_add` / `vocab_edit` / `vocab_delete` | VOC-005 |
| `app/(english)/my/notebook/actions.ts`, `NoteForm.tsx`, `EntryActions.tsx`, `NotebookSections.tsx` | own-note form and list | Vocabulary part | VOC-006 |
| `e2e/lessonNotebook.spec.ts`, `e2e/selectionSave.spec.ts` | own notes | rewritten for Vocabulary | VOC-005 |
| `supabase/verify/112_notebook.sql:197, 267–283` | calls `notebook_add_note` as authenticated | adapted to assert the revoke (a positive control: the service role still can) | VOC-006 |
| `scripts/seed-local-fixtures.ts` | own notes | kept (they are the import's local input), plus Vocabulary seeds | VOC-002 |
| privacy policy, own-notes rows | — | rewritten | OPS-063 |
| own rows in `notebook_entries` | kept | each deleted by `_vocab_import_own_notes()` once copied (4.2) | VOC-002 |

**Amended by the owner, 2026-12-18 (OPS-063 review).** The move deletes: the import deletes each
original own row once it is copied, in the same transaction (4.2). Nothing else deletes or
rewrites an own note. Removing the dormant functions is not carded.

### 4.2 The import

`_vocab_import_own_notes()` (VOC-002 defines it; the owner runs it on hosted after the push that
ships VOC-005 and VOC-006, 0331 ruling 11). For each `kind = 'own'` row:

- **Within the rule** → a `vocab_words` row: phrase, note, course, lesson and titles kept,
  `context` NULL, `translation` from the course's word list or NULL, `source_entry_id` = the
  entry's id. An imported word is never sent to Anthropic or Google (no translation by the sweep,
  no clip) until the learner edits it or saves it again (owner, 2026-12-18, OPS-063: the ground
  for no in-app notice for policy 1.19). VOC-001's "source `learner`"
  means the word's origin, which `source_entry_id` records; `translation_source` only says where
  the translation came from (owner, 2026-12-18).
- **Over it** (≤ 200 characters by 112's CHECK) → the same row, `fits_rule` false: shown in
  Vocabulary marked "not in the Quiz", never translated or voiced, never offered to the Quiz,
  brought in by shortening it (VOC-006).

`INSERT ... ON CONFLICT DO NOTHING` on `source_entry_id`, so a second run copies 0. In the same
transaction it deletes each own row that was copied (imported, or merged under 4.3); a row
skipped as a duplicate or at the cap is kept. It returns and prints `{ own_notes,
already_imported, imported_in_rule, imported_long, merged_note, skipped_duplicate, skipped_cap,
own_deleted, words_before, words_after, own_before, own_after }` (owner, 2026-12-18).

### 4.3 Duplicates and the cap (owner, 2026-12-18)

A note whose `phrase_key` the learner already has as a word (saved through the new chip between
the push and the import, or an earlier own note with the same phrase):

- **the existing word has no note** and the own note has one → the own note's note is copied
  onto the word (`updated_at` set; nothing else on the word changes) and counted in
  `merged_note`;
- **otherwise** → skipped and counted in `skipped_duplicate`. A note the learner wrote later is
  never overwritten.

Idempotence holds: a copied or merged row is deleted, so a second run does not see it, and a
skipped row is skipped again, copying 0. A note that would take a learner past 1,000 words is
skipped and counted in `skipped_cap`. A skipped own row stays in `notebook_entries` and the data
export.

**Hosted, 2026-12-18 (0331 Phase 1, `db query --linked`, read-only):** 10 own notes, 1 over 5
words or 40 characters, 5 with a note. The import's printed counts are the evidence on the day;
this file's rule may count the one long note differently from the Phase 1 query, so the
expectation is "about 9 in, about 1 long", not a number to match.

### 4.4 Shared and private translations and clips (owner, 2026-12-18, OPS-063 review)

Only a phrase highlighted in lesson text (it has a source sentence from the lesson) reads and
writes the shared translation cache (`vocab_translations`) and the shared clip (`vocab_audio`).
A typed phrase and a phrase added from Fixes (which comes from the learner's own speech) get a
translation and a clip stored with that learner's word only, used for nobody else, and deleted
with the word or the account. The lookup order for those is the course's word list, then the
AI call; the cache is neither read nor written. This changes `vocab_fill_translation`'s cache
upsert and `vocab_fill_audio`'s sharing as drafted in sections 1 and 2: VOC-002, VOC-003 and
VOC-004 settle the mechanism (where a private clip is stored, and how the word records which
kind it is) at their plans, and privacy policy 1.19 sections 5 and 7 are what they must match.

**Settled at VOC-002's plan (owner, 2026-12-18; migration 136).**

- **The word records its kind** in `vocab_words.origin`: `lesson_text`, `typed`, `fix` or
  `import`, set by the RPC and never by the caller. `vocab_add` with a sentence (and a lesson) is
  `lesson_text`, without one `typed`; `vocab_add_from_fix` is `fix`; `_vocab_import_own_notes` is
  `import`. A CHECK keeps a `lesson_text` word's sentence non-null, and `import` exactly when
  `source_entry_id` is set.
- **Only `lesson_text` uses the cache.** The cache is keyed by `(phrase_key, lesson_id,
  sentence_hash)`, every column NOT NULL, where `sentence_hash` is SHA-256 (hex) of the stored
  sentence after the whitespace normalisation `lib/vocabulary/phrase.ts` `vocabContext` applies
  (`_vocab_space` in SQL, held to the same cases as the word rule). So the `NULLS NOT DISTINCT`
  and `COALESCE` forms in section 1 are both gone, and hosted's PostgreSQL version no longer
  matters here. `_vocab_lookup` takes the hash as a fourth argument; a NULL hash (every origin
  but `lesson_text`) never reads the cache.
- **The minimum check, and no more.** A sentence is accepted only when the phrase occurs in it,
  compared on `phrase_key`'s folding (`phrase_not_in_context` otherwise). There is no check
  against the lesson document, so a learner can still send a made-up sentence; the hash then
  keys a cache row no real lesson sentence ever looks up.
- **An edit cannot move a word into the cache.** When `vocab_edit` changes a `lesson_text`
  word's `phrase_key` to one not in its sentence, the word becomes `typed`.
- The private clip's storage stays VOC-004's; the private translation is the word's own
  `translation` column, so it needs nothing new.
- Policy 1.19 section 5 says a highlighted word's translation is reused "for the same word in the
  same lesson"; keying by sentence shares less than that, never more, so the policy needs no
  change.

**Settled at VOC-004's plan (owner, 2026-12-19 and 2026-12-22; migration 144, docs/decisions/0350).**

- **One public bucket, `vocab-audio`, with two kinds of path.** Only the service role writes it.
  There is no `storage.objects` policy for anon or authenticated, so nobody can list it, and a
  clip is served by its URL alone.
- **A `lesson_text` word's clip is shared** at `shared/<sha256(phrase_key || ':' || voice)>.mp3`,
  with one `vocab_audio` row per `(phrase_key, voice)`. A phrase already voiced there costs
  nothing and claims nothing (section 5.4).
- **A `typed` or `fix` word's clip is private** at `private/<random uuid>.mp3`. An `import` word
  is voiced only once the learner edits it, and then the same way. Only that word's `audio_key`
  references a private clip: it has no `vocab_audio` row, and `shared/` is neither read nor
  written for it, even when the same phrase is already voiced there.
- **A private clip is deleted with its word or the account.**
  - `vocab_delete`, `vocab_edit` (on a phrase change) and `delete_my_account` return the private
    path they orphan, and the server removes the object through the Storage API (SQL cannot delete
    a storage object).
  - The nightly speech sweep removes any `private/` object that no word references, as the
    backstop for a removal that failed.
- **The word records which kind its clip is** by the path prefix; no new column.
- **Policy 1.19 matches:** sections 5 and 7 (the retention rows "reused for every learner who
  saves the same word" and "stored with your word only; deleted when you delete the word or
  close your account") need no change.

## 5. The caps

1. **1,000 words per learner** (`vocab_word_limit()`), the own-note cap today (112:108, 0331
   ruling 6), enforced by the trigger. Imported long notes count. At the cap `vocab_add` raises
   `PT429` `word_cap` and the chip says the list is full (wording: VIS-009).
2. **New AI translations: 50 per learner per rolling 24 hours** (owner, 2026-12-18;
   `vocab_ai_daily_limit()`), the 096/129 window shape: the newest 50 `translation` claims in the
   window, the oldest of them freeing the next place. Only a call that reaches the provider
   claims: a course-list or cache hit (`_vocab_lookup`) is free, and the server calls
   `vocab_claim` only after the lookup missed. A failed call releases its claim.
3. **Why 50, and what it costs.**
   - A course is about an hour of work finished in a week (handoff, "Course and lesson shape"):
     a learner who takes a whole 8-lesson course in one day and saves about 5 new phrases a
     lesson stays under 50, and list and cache hits make that easier as the lists fill.
   - Cost per call is an **estimate, not a measurement; VOC-003's benchmark measures the real
     one**. Assumed: about 300 input and 20 output tokens a call (the instruction, the phrase and
     its sentence in; one short translation out). At Claude Haiku 5.5's prices as the owner gave
     them on 2026-12-18 ($0.10 input, $0.50 output per million tokens; not yet in
     `lib/costs/prices.ts`, which VOC-003 extends): 300 × 0.10 / 10⁶ + 20 × 0.50 / 10⁶ =
     $0.00003 + $0.00001 = **$0.00004 a call**, so 50 a day is **$0.002 per learner per day** at
     most, and a learner's 1,000 words about $0.04. If VOC-003 picks Sonnet 5.5 instead, the
     figure is recomputed at its price in that card.
   - Compared: voice analysis and the writing check are capped at 10 a day (096:113, 129:122),
     but each is a far larger call.
   - If VOC-003 measures a cost per call more than three times this estimate, the cap is
     revisited before the feature goes live.
   - Not built: a global daily ceiling across learners. The per-account cap and the Costs page
     (0207) are the control; a new account per day is the abuse it does not stop.
4. **Speech: 50 new clips per learner per rolling 24 hours** (owner, 2026-12-18), the same
   mechanism and window with `kind = 'speech'`, counted apart from translations. Only a clip
   actually generated claims: `vocab_audio` is checked for `(phrase_key, voice)` first, and a
   phrase already voiced, by anyone, costs nothing and claims nothing. A failed generation
   releases its claim. At the cap the word is saved without ▶ and VOC-004's retry sweep voices it
   once the window frees a place.
5. **What the learner sees at the cap.** The word is saved, exactly as when a call fails: the
   chip and the list show "translation pending" with a field to type one (0331 input 3). No count
   and no error. The sweep (VOC-003, the 0319 cron pattern) fills it once the window frees a
   place; a translation the learner typed first wins (`vocab_fill_translation` writes only into
   NULL). Wording: VIS-009.

## 6. Study rules (0331 rulings 10 and 14)

- No bulk reset of boxes anywhere in the MVP: no button, no RPC, no migration.
- A new word is in box 0. "Still learning" sets that word's box to 0. "Know it" sets box 0 to 1
  and leaves any other box as it is. `vocab_set_box` is called only when the box changes, so
  `box_changed_at` is the time of the last change.
- "Study again" plays every word in the current filter, whatever its box. Within a session,
  rounds repeat the cards answered "Still learning" (0331 input 9).
- Test and Match never call `vocab_set_box`.
- These are lib rules (`lib/quiz/study.ts`, VOC-008) with tests; SQL accepts any box 0–5 for the
  caller's own word, because VOC-011 will need the higher boxes and the box decides nothing
  anyone else sees.

## Rejected

- **A translation and audio inside `vocab_add`.** SQL cannot call the provider, and a word must
  never wait on one (VOC-003: a failed call never blocks the word).
- **Copying own notes in a migration**: 0331 ruling 11.
- **One `vocab_words` table for the author list too.** The list has no learner and must never be
  readable by one (0331 input 8).
- **Counting the cap on the ledger.** It carries no user id, by design (104).

## Revisit when

- VOC-003's benchmark puts the cost per call at more than three times the estimate in 5.3.
- A learner reaches either 50 cap in normal use (the claims table will show it).
- VOC-011 needs more than 6 boxes.
- Hosted turns out to be below PostgreSQL 15: the `COALESCE` index in section 1 applies, no
  other change.
