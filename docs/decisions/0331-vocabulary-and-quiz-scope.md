# 0331 — Vocabulary and the Quiz: scope, settled inputs and rulings

2026-12-18. Owner, in a project thread, then three checkpoints in Claude Code over
`prompts/vocabulary-backlog.md` (Phase 1 audit, Phase 2 card review, Phase 3 write). Creates the
`VOC` epic (M4) and the cards VOC-001..012, OPS-063, CNT-022, AUTH-031 and VIS-009. Replaces the
2026-12-11 draft (Leitner review over notebook entries), which the owner redesigned and which
never reached the board.

The bar: a signed-in learner highlights a word or short phrase in a lesson and it lands in their
Vocabulary with a Russian translation and an American voice. Under My learning, a Quiz drills
those words, and only those, in three modes: Study, Test and Match. A course author keeps a word
list per course, possibly thousands of words long, that translates most highlights without an AI
call.

## Settled inputs (owner, 2026-12-18)

1. **Highlight to Vocabulary.** The Save chip (PROG-024, 0255/0256) and the strip button's typed
   form (PROG-022, 0248) save to Vocabulary, not to the notebook's own notes. Limit: at most 5
   words and 40 characters; a longer selection shows "Pick up to 5 words" and saves nothing.
   Signed-in only (0246 Decision 2).
2. **The notebook has two parts: Fixes and Vocabulary.** Phrases and To try leave the page. Own
   notes within the limit move into Vocabulary; longer ones stay visible there, marked, and never
   enter the Quiz. To try is no longer shown. Said phrases: see ruling 2 below.
3. **A word shows** the phrase, one Russian translation for its meaning in that sentence, a ▶
   button, and the lesson sentence as its example. The learner can edit the translation.
4. **Fixes feed Vocabulary.** A "+" on a fix adds its Better line when it is 5 words or fewer; for
   a longer one the learner highlights a part, under the same rule.
5. **The author's word list.** Each course has a word list with Russian translations, written in
   the course file and imported like the signature phrases (0279), possibly thousands long. The
   import-course session drafts translations; the partner checks them in Studio, which pages and
   searches on the server, filters missing translations, edits inline and bulk-imports a file.
6. **Translation order.** The course's own list, then an AI call that gets the phrase and the
   sentence it was highlighted in. Claude Haiku 5.5 if a benchmark shows it matches Claude
   Sonnet 5.5 on this job; the owner signs off. Not Cambridge Dictionary (API by application
   only, its terms forbid storing or caching results, no English–Russian data listed).
   Wiktionary's open data (EN→RU, CC BY-SA) is the fallback if context does not fix ambiguity. A
   Cambridge licence remains the owner's option, outside these cards.
7. **Pronunciation of the original only**, General American, young female. Generated when a
   learner first adds a phrase, stored once, shared by every learner with that phrase. Never
   generated for a whole author list.
8. **The Quiz** is a new element on My learning. Its only source is the learner's own
   Vocabulary; the author list is never playable. With no words there is no Quiz, only an
   invitation to highlight words. Quizlet is the reference for the ideas. Scope: all the
   learner's words, filtered by course chips.
9. **Three modes.** Study: a flip card (English and ▶ on the front, Russian on the back), "Know
   it" / "Still learning", rounds repeat the cards still being learned. Test: 10 questions,
   multiple choice both ways and typing the English only (typed Russian is never checked); the
   score is shown and not saved. Match: 6 pairs against a timer with a personal best; no
   leaderboards.
10. **Leitner later**, Study only; Test and Match never move a word. The MVP stores a box per
    word from day one so Leitner needs no migration (VOC-011).
11. **Access.** Free for every signed-in learner on any course. New AI translations are capped
    per learner per day (the number: VOC-001).
12. The project's chat sessions never write to the repo; implementation arrives as prompts.

## Assumed decisions, as amended

- **A.** Milestone M4, new epic `VOC`; OPS, CNT, AUTH and VIS cards stay in their epics. Ranks
  4520–4660, after every open M4 card.
- **B. Tables.** `course_words` (written only by `replace_course_words`, service role, and
  Studio's RPCs; no grant to anon or authenticated). `vocab_words` (phrase, `phrase_key`,
  translation and its source `author` / `ai` / `learner`, an optional note up to 500 characters,
  context sentence, course and lesson, `box` smallint, `box_changed_at`, audio key). `vocab_audio`
  (`phrase_key` and voice → storage path, shared). A translation cache keyed by `phrase_key` and
  lesson, with no user id.
- **C. Lookup order:** the course's own list, the cache, then the AI call. Other courses' lists
  are never used.
- **D. Teacher's view:** Vocabulary is private to the learner (0241). A linked teacher sees Fixes
  and summaries in the 0244 scope; no said phrases (ruling 3).
- **E.** Match's personal best in browser storage, per course filter; no schema.
- **F.** Google Cloud Text-to-Speech; VOC-004 compares at least 3 en-US young female voices and
  the owner picks by ear. Reachability from Vercel is checked by the owner from a preview first.
- **G.** No budget is raised for the lesson; translation and ▶ load on tap.
- **H.** The handoff's "no drills" for the notebook is replaced (same commit as this file); the
  SRS line in "Deliberately out of scope" stays until VOC-011.

## Phase 1 findings this rests on

- The selection bar of PROG-023 no longer exists; PROG-024 replaced it with the Save chip, which
  also has "Add a note".
- `readLessonSelection` gives `before`/`after` only from the start and end text nodes, so a
  context sentence needs its own field from the nearest block.
- `provider_usage_events` CHECKs provider (`anthropic`, `assemblyai`, migration 104) and feature
  (129); `lib/costs` hard-codes the same providers.
- `MatchingRenderer` is drag-and-submit on dnd-kit and imports `alliengllCopy`; not a fit for
  Match.
- Hosted, 2026-12-18 (read-only, `npx supabase@2.120.0 db query --linked`): database 74 MB of
  500 MB; Storage 373.7 MB of 1 GB; own notes 10, of which 1 over 5 words or 40 characters and 5
  with a note; said rows 22; fix rows 10. Local stack: 1 own note, 0 over the limit (one row is
  not evidence).
- Readers and writers of own notes: `notebook_add_note` / `notebook_edit_note` /
  `notebook_delete_entry` and the cap trigger (112); `my_notebook()` and `lib/notebook`'s
  `parseNotebook`, `phrases`, `record`, `readRows`, `recordings`; `textFile.ts`;
  `accountExport.ts`; `delete_my_account` (latest body 131); the e2e specs `lessonNotebook` and
  `selectionSave`; `seed-local-fixtures.ts`. `linked_student_notebook` already excludes own rows.

## Rulings (owner, Phase 1 and Phase 2)

1. **Notes.** `vocab_words` has an optional note (≤ 500 characters). It shows under the word; the
   Quiz never uses it; the chip's "Add a note" edits it. Own notes move with their notes.
2. **Said phrases.** `_notebook_copy` stops copying them and the existing said rows are deleted,
   counts printed before and after (VOC-012). The record row loses "phrases said out loud";
   "notes saved" becomes "words saved".
3. **Teacher view in SQL (0244).** VOC-012's migration re-emits `linked_student_notebook` without
   said phrases. `lib/teacherLinks.ts:92`, the policy's lines on said phrases and the teacher
   seeing them, and the Studio Guide's linked-notebook text change in VOC-012's commit and are
   applied with it, so no text is ahead of or behind the SQL.
4. **VOC-005 targets the Save chip.** The sentence is a separate `sentence` field from
   `readLessonSelection`, cut by a pure lib function tested on a sentence across bold text;
   `selectionPhrase`'s return value is unchanged.
5. **Ledger.** VOC-003 and VOC-004 each widen the CHECKs in their own migration (provider
   `google`; features for translation and speech) and update `UsageProvider` and `balance.ts`,
   with tests. VOC-004 starts with the owner's speech call from a Vercel preview; no reach, stop.
6. **Cap:** 1,000 words per learner, as own notes today; the storage estimate (about 100 MB at
   1,000 learners × 200 words; about 15 MB for 30,000 author words; about 6 KB a clip) stands.
7. **Match:** a tap-tap game grid; only `lib/items/shuffle.ts` is reused.
8. **Retirements.** The three lesson links to the Phrases tab, `notebookHref`'s default tab,
   `notebookCopy` and `notebookView`'s totals go in VOC-006; the privacy policy's own-notes
   rows in OPS-063 and its said-phrase rows in VOC-012; seeds in VOC-002; the lesson e2e specs in
   VOC-005.
9. **Paging.** Vocabulary is read through `my_vocabulary` a page at a time; `my_notebook()` keeps
   serving Fixes and Recordings unchanged.
10. **Split.** VOC-002 (tables, RPCs, erasure, export, seeds) and VOC-012 (said phrases retired,
    the one destructive migration, alone for gate item 4).
11. **Own notes move through `_vocab_import_own_notes()`**, idempotent, which the owner runs after
    the push that ships VOC-005 and VOC-006, printing counts before and after. Copying them in a
    migration would miss notes saved through the old RPC until the new UI is deployed.
12. **CNT-022** drops the in-app import; the import-course skill's guide says how to draft
    translations.
13. **`box_changed_at`** is in VOC-002, so VOC-011 can read Study activity without new tracking.
14. **"Study again"** never resets: it plays every word in the filter; "Still learning" sets
    that word's box to 0, "Know it" leaves it. No bulk reset of boxes anywhere in the MVP.
15. **VIS-009** is ranked 4535, so design runs beside the schema cards.
16. **VOC-004's bucket** is decided at its plan; the owner leans public, paths keyed by a hash of
    `phrase_key` and voice, since a clip holds no personal data. VOC-004 prints current storage
    use beside its projection.
17. Hosted queries run only as the owner allows them, each one.

## Not carded

Streaks, XP, reminders and leaderboards; speaking exercises; voicing translations; a teacher
seeing a student's Vocabulary; other courses' word lists for lookup; a Cambridge licence;
signed-out saving; the in-app course import drafting word lists.

## Revisit when

- VOC-003's benchmark shows ambiguity errors that context does not fix (Wiktionary, or a
  licence).
- VOC-004's preview call cannot reach Google, or storage nears the Free plan's 1 GB.
- VOC-011 has MVP usage to read.
