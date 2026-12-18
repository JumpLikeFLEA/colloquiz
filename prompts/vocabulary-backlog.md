<!-- Scratch prompt for scoping Vocabulary and the Quiz. Delete this file once
     every card it creates reaches Done. Staging, not a durable doc. Written in a
     project thread on 2026-12-18 against commit a464c4c (migrations through
     135, decisions through 0330, highest keys PROG-027 / OPS-062 / VIS-008 /
     CNT-021 / AUTH-030, highest rank 4510). Replaces the 2026-12-11 draft
     (Leitner review over notebook entries), which the owner redesigned. -->

# Prompt: fill the board with Vocabulary and the Quiz

Paste this into Claude Code in the Colloquiz repo. Put this file at
`prompts/vocabulary-backlog.md` and commit it first, on its own.

**Checkpointed: four phases, three hard stops.** Do NOT run it with
`--no-approval`. Phases 1 and 2 write nothing. Phase 3 writes `backlog.mjs`,
one decision file, the handoff delta and the CLAUDE.md key list. Phase 4
writes to the live board.

The bar every card is judged against: **a signed-in learner highlights a word
or short phrase in a lesson and it lands in their Vocabulary with a Russian
translation and an American voice. Under My learning, a Quiz drills those
words, and only those words, in three modes: Study, Test and Match. A course
author keeps a word list per course, possibly thousands of words long, that
translates most highlights without an AI call.**

Read `docs/handoff.md` ("Product thesis", "Deliberately out of scope for v1",
"Performance boundary", "Audience and language"), `CLAUDE.md` (standing rules,
"The hosted-apply gate", "Working on a board issue") and decisions 0007, 0013,
0014, 0015, 0083, 0095, 0156, 0207, 0235, 0236, 0241, 0244, 0246, 0248, 0253,
0254 and 0279 first. **Do not re-open anything they settle**, except where a
settled input below changes it on purpose. If a Phase 1 finding contradicts
them in any other way, say so and stop.

---

## Settled inputs: not up for re-litigation

Owner, project thread of 2026-12-18 (his own words, plus the recommendations he
accepted the same day).

1. **Highlight to Vocabulary.** A learner highlights a word or short phrase in
   a course, and it goes to **Vocabulary**, not to the notebook's own notes as
   today (PROG-023, 0253). The typed form behind the strip button (PROG-022,
   0248) saves to Vocabulary too. **Limit: at most 5 words and 40
   characters.** A longer selection shows "Pick up to 5 words" and saves
   nothing. Signed-in only, as before (0246 Decision 2).
2. **The notebook has two parts: Fixes and Vocabulary.** The Phrases and To
   try tabs leave the page:
   - own notes within the limit move into Vocabulary;
   - longer own notes stay visible in Vocabulary, marked, and never enter the
     Quiz;
   - said-out-loud phrases and To try are no longer shown. Nothing is
     deleted, and the copy from voice analysis keeps running (0235), so
     either can come back.
3. **A word shows** the phrase, one Russian translation for the meaning it has
   in that sentence, a ▶ button, and the lesson sentence it came from as the
   example. The learner can edit the translation on their own word.
4. **Fixes feed Vocabulary.** A "+" on a fix adds its "Better" line when that
   line is 5 words or fewer. For a longer one, the learner highlights the part
   they want, with the same rule as in lessons.
5. **The author's word list.** Each course has a word list with Russian
   translations, written in the course file and imported like the course's
   signature phrases (0279). It may run to hundreds or thousands of words. The
   import session drafts translations and the partner checks them in Studio.
   Studio must handle big lists: paged and searchable on the server, never
   loaded whole, a "missing translation" filter, inline edit, and bulk import
   from a file.
6. **Translation order.** The course's own word list first, then an AI call
   for anything it doesn't cover. The call gets the phrase **and the sentence
   it was highlighted in**, so the context picks the meaning. Model: Claude
   Haiku 5.5 if a benchmark shows it matches Claude Sonnet 5.5 on this job;
   the owner signs off.
   **Not Cambridge Dictionary.** Its API is by application only, its ordinary
   terms forbid storing or caching results, and it lists no English–Russian
   data. If the benchmark shows ambiguity errors that context doesn't fix,
   Wiktionary's open data (EN→RU, CC BY-SA) is the fallback for candidate
   meanings. A Cambridge licence remains the owner's option, outside these
   cards.
7. **Pronunciation of the original only, never the translation.** The voice is
   General American, young female. Audio is generated **when a learner first
   adds a phrase**, stored once and shared by every learner with that phrase.
   It is never generated for a whole author list.
8. **The Quiz** is a new element on My learning (`/my`). Its only source is
   the learner's own Vocabulary: the author list is never playable. With no
   words, there is no Quiz, only an invitation to highlight words in a lesson.
   The main reference is Quizlet: copy its main ideas now and adapt them
   later. Scope: all of the learner's words, filtered by course chips as in
   the notebook (courses play the role of Quizlet's "sets").
9. **Three modes.**
   - **Study:** a flip card (English and ▶ on the front, Russian on the back),
     with "Know it" / "Still learning". Each round repeats the cards still
     being learned until all are known.
   - **Test:** 10 questions mixing multiple choice (both directions) and
     typing, where the learner types only the English. Typed Russian is never
     checked, because of synonyms. The score shows at the end and is not
     saved.
   - **Game (Match):** 6 pairs against a timer, with a personal best. No
     leaderboards (handoff, "Deliberately out of scope").
10. **Leitner later.** Not in the MVP. When it comes, it drives Study only;
    Test and Game stay free practice and never move a word. The MVP stores a
    box per word from day one, so Leitner switches on without a migration.
11. **Access.** Free for every signed-in learner, on any course. New AI
    translations are capped per learner per day.
12. **This project's chat sessions never write to the repo.** Every
    implementation arrives as a prompt for Claude Code; this file is one.

## Facts the plan rests on (re-check each pointer in Phase 1)

13. **Saving from a lesson today:** `lib/notebook/selectionPhrase.ts`
    (PROG-023, 0253/0254) turns a selection into a phrase, with a 200-character
    maximum (`PHRASE_MAX`, `lib/notebook/noteForm.ts`) and no word limit. The
    strip button's form is PROG-022 (0248). Both write through
    `notebook_add_note` (112).
14. **The notebook:** tabs `phrases | fixes | to-try` (`lib/notebook/tabs.ts`).
    The page is `app/(english)/my/notebook/`. `notebook_entries` (112:35) has
    kinds `said`, `fix` and `own`, with a cap on own notes
    (`notebook_enforce_note_cap`). The teacher's view is PROG-020 (0244,
    `lib/notebook/teacherView.ts`, `linked_student_notebook`), and the .txt
    download is PROG-019 (`lib/notebook/textFile.ts`).
15. **Course phrases pipeline:** `replace_course_phrases` (118, service role
    only), `scripts/import-lesson.ts --phrases-only`, and
    `lib/coursePhrases/phrases.ts` mirroring the SQL rules. Course files live
    in the owner's clone (`authored/courses/<slug>.json`), not in the repo.
16. **AI usage:** `provider_usage_events` and `record_provider_usage` (104,
    0207), and `lib/costs/`. The callers are voice analysis, the course import
    and the writing check (0313).
17. **Item engine:** `lib/items/` (`matching.ts`, `slots.ts` with its
    normalisation, 0014/0015; `shuffle.ts` with seeded shuffles, 0007).
    Renderers live in `app/components/lesson-player/practice/`.
18. **My learning** is `/my` (`app/(english)/my/`, label in `myTabsCopy.ts`),
    with tabs Overview, Notebook, Messages and Settings.
19. **Supabase plan:** Free (500 MB database, 1 GB storage, 5 GB egress at
    supabase.com/pricing, 2026-12-18). Estimates to re-check against the live
    size: an author word row is about 0.5 KB, so 30,000 words is about 15 MB;
    learners' words at 1,000 × 200 are about 100 MB; a short MP3 clip is about
    6 KB.
20. **Board numbers (re-derive):** highest keys PROG-027, OPS-062, VIS-008,
    CNT-021, AUTH-030, no VOC epic; highest rank 4510 (M4 spans 2600-4510);
    latest decision 0330; latest migration 135.

## Decisions assumed by this prompt (the owner overrides before Phase 1)

- **A. Milestone M4 and a new epic `VOC`** ("Vocabulary and Quiz"). OPS, CNT,
  AUTH and VIS cards stay in their own epics. Ranks run 4520-4660, after
  every open M4 card.
- **B. Tables.**
  - `course_words` (the author list: course, phrase, `phrase_key`,
    translation, optional note), written only by `replace_course_words`
    (service role) and Studio's own RPCs.
  - `vocab_words` (the learner's words: phrase, `phrase_key`, translation and
    its source (`author` / `ai` / `learner`), context sentence, course and
    lesson, a `box` smallint (0 = still learning, 1 = known in the MVP), and
    the audio key).
  - `vocab_audio` (`phrase_key` and voice → storage path, shared).
  - An AI translation cache keyed by `phrase_key` and lesson, so the same
    highlight in the same lesson is translated once.
- **C. Lookup order** for a highlight: the course's own list, then the cache,
  then the AI call. Other courses' lists are NOT used, because a word can mean
  something else in another course's level and context.
- **D. Teacher's view.** Vocabulary is private to the learner, as own notes
  are (0241). A linked teacher keeps seeing Fixes in the 0244 scope; the said
  phrases leave the teacher's view as they leave the learner's.
- **E. Match's personal best** is kept in browser storage, per course filter.
  No schema. It is lost across devices, which is acceptable for a game.
- **F. Text-to-speech provider:** Google Cloud Text-to-Speech (monthly free
  tier; Chirp 3 HD, Neural2 and WaveNet voices). VOC-004 compares at least 3
  en-US young female voices, and the owner picks by ear. Phase 1 checks that
  the provider's host is reachable from Vercel and adds it to the usage ledger
  as its own provider.
- **G. No new budget for the free lesson.** The save bar's translation and ▶
  load on tap. Every UI card measures before and after; no card raises a
  budget.
- **H. Handoff delta.** The thesis's "no drills" for the notebook is replaced
  by: "Vocabulary and the Quiz are practice the learner chooses; no streaks,
  XP, reminders or leaderboards". The SRS line in "Deliberately out of scope"
  stays until VOC-011 decides Leitner.

---

## Phase 1: audit (writes nothing; STOP at the end)

Re-check every pointer in 13-20 and print what changed. Then answer:

1. Every reader and writer of own notes (`notebook_add_note`, the cap, the
   teacher view, the .txt download, the account export) and what each one
   does once own notes move to `vocab_words`.
2. How many own notes on the local stack exceed 5 words or 40 characters, and
   the live counts if the owner allows a hosted select.
3. Whether `selectionPhrase` can carry the sentence the selection sits in
   (needed by input 6) without changing what it returns today.
4. The database's current size on hosted (owner runs the query), against the
   Free plan's 500 MB, with the estimates in fact 19.
5. Whether the matching renderer works outside the player at 360px with 6
   pairs, and what it pulls into the bundle.
6. Anything else that input 2 retires: copy, Studio Guide articles, the
   teacher-link statement (`lib/teacherLinks.ts`) and the privacy policy's
   description of the notebook.

Print findings and conflicts. STOP.

## Phase 2: review the draft cards (writes nothing; STOP at the end)

Keep, merge, split or drop each card below. Flag weak acceptance lines. Check
the dependency graph (`cards N cycle false`) and ranks (`rank inversions
none`). STOP.

## Phase 3: write (STOP at the end)

Write the kept cards into `scripts/board/backlog.mjs`, with the `VOC` epic
added to `EPICS`. Write one decision file (next free number, re-checked at
write time) recording inputs 1-12 and the assumed decisions as amended. Write
the handoff delta (assumed H) and add `VOC-` to CLAUDE.md's key list. Show the
diff, run `npm run check && npm test`, commit, STOP.

## Phase 4: board

Run bootstrap for the new cards only. Print the issue numbers. STOP.

---

## Draft cards

```js
  {
    key: 'VOC-001',
    title: 'Vocabulary and Quiz: the model, the move out of the notebook, and the limits',
    milestone: 'M4',
    epic: 'VOC',
    type: 'decision',
    rank: 4520,
    dependsOn: [],
    goal:
      'Settles what every VOC card shares before any migration: the tables and RPCs (assumed B), the lookup order (C), the 5-word / 40-character rule and how words are counted (hyphens, apostrophes, contractions), what happens to own notes, said phrases and To try (input 2), the teacher\'s view (D), and the per-learner daily cap on new AI translations.',
    acceptance: [
      'A decision file (next free number) states the schema, each RPC\'s signature and who may call it, and a table of every reader and writer of own notes found in Phase 1 with its new behaviour.',
      'The word rule is written with worked examples: "get rid of" (3), "I\'d rather not" (3), "well-known" (1), "break the ice." (3, full stop trimmed), a 6-word line (refused), a Russian selection (counted the same way). lib and SQL share one definition.',
      'The own-notes move is specified: within the limit -> vocab_words with source `learner` and no context sentence; over it -> kept and shown, marked, never offered to the Quiz. Counts from Phase 1 item 2 are printed.',
      'The daily cap is a number with the reason, and what the learner sees at the cap (the word is saved; its translation waits until tomorrow or the learner types one).',
      'The handoff delta (assumed H) is in the same commit. The owner reads the file before any VOC task starts.',
    ],
    notes: 'First pickable card and a decision card on purpose: `work on next` returns to chat.',
  },
  {
    key: 'OPS-063',
    title: 'Privacy policy: Vocabulary, AI translations and pronunciation audio',
    milestone: 'M4',
    epic: 'OPS',
    type: 'task',
    rank: 4530,
    dependsOn: ['VOC-001'],
    goal:
      'Vocabulary keeps a new category of data (each learner\'s words, translations, context sentences and Study state). It sends phrases and their lesson sentence to Anthropic for translation, and phrases to Google for speech. The policy must describe all of it before VOC-002 reaches hosted (the OPS-043 precedent).',
    acceptance: [
      'docs/release/legal/privacy-policy.md gains Vocabulary as its own category: what is kept, who sees it (the learner only), how long (until the learner deletes the word or the account), export and erasure. The notebook\'s section drops own notes, said phrases and To try as they leave the page (input 2).',
      'The processors section adds the translation call (the phrase and its lesson sentence, never a user id, a quote or a recording) and the speech provider (the phrase text only). It says audio and AI translations are shared across learners by phrase.',
      'Version bump per 0083; whether notice is needed under 0095 is written in the evidence.',
      'The diff is shown to the owner before commit (the ANON-019 precedent).',
    ],
    notes: 'Unblocks the hosted apply of VOC-002, VOC-003 and VOC-004.',
  },
  {
    key: 'VOC-002',
    title: 'Vocabulary: tables, RPCs and the move of own notes',
    milestone: 'M4',
    epic: 'VOC',
    type: 'task',
    rank: 4540,
    dependsOn: ['VOC-001', 'OPS-063'],
    goal:
      'The learner-side schema VOC-001 settled: vocab_words, vocab_audio and the translation cache, owner-only RLS, writes through SECURITY DEFINER RPCs. Existing own notes move in once, inside the migration.',
    acceptance: [
      'A migration (next free number, re-derived) creates the tables and the RPCs: vocab_add(p_phrase, p_context, p_course, p_lesson), vocab_add_from_fix(p_entry, p_phrase), vocab_edit_translation(p_word, p_text), vocab_delete(p_word), vocab_set_box(p_word, p_box), my_vocabulary(p_course). The word rule is a CHECK and a function, mirrored by lib/vocabulary/phrase.ts with a parity test.',
      'Adding the same phrase_key twice for one learner returns the existing word, not a duplicate. A phrase over the limit is refused, with a positive control beside each refusal.',
      'Own notes move per VOC-001: the migration copies them and the counts before and after are printed. notebook_add_note is retired or redirected as VOC-001 decided.',
      'delete_my_account re-emitted from its latest body with an explicit DELETE for vocab_words (profiles survives erasure). lib/accountExport.ts carries the learner\'s words, with a test.',
      'A verify script with a positive control beside every denial: another learner, a teacher and anon cannot read or write a learner\'s words.',
      'Applied to hosted only through the gate, after OPS-063 is published; `npm run check && npm test` exit 0.',
    ],
    notes: 'Schema change: stop and ask at the plan.',
  },
  {
    key: 'CNT-022',
    title: 'Course word lists: in the course file, through the importer',
    milestone: 'M4',
    epic: 'CNT',
    type: 'task',
    rank: 4550,
    dependsOn: ['VOC-001'],
    goal:
      'Input 5: a course file gains an optional `words` list ({ phrase, translation, note? }), possibly thousands long, written to course_words by replace_course_words (service role only), the 0279 pattern. The import session drafts translations; the partner checks them in Studio (AUTH-031).',
    acceptance: [
      'A migration (next free number) creates course_words with a unique (course, phrase_key), the word rule from VOC-001, and replace_course_words. lib/courseWords/words.ts mirrors every SQL rule so a course file fails offline, before any write.',
      'scripts/import-lesson.ts gains --words-only beside --phrases-only, and the in-app import\'s plan step reads `words`. 5,000 words import in one call within the function\'s time limit, measured on the local stack.',
      'The size of 5,000 rows with indexes is printed from pg_total_relation_size and compared with fact 19.',
      'The course-file guide the import session follows says how to draft translations: one Russian translation per phrase for the meaning used in the course, no synonyms list.',
      '`npm run check && npm test` exit 0.',
    ],
    notes: 'Schema change: stop and ask at the plan. Can run beside VOC-002.',
  },
  {
    key: 'AUTH-031',
    title: 'Studio: a course\'s word list, built for thousands of rows',
    milestone: 'M4',
    epic: 'AUTH',
    type: 'task',
    rank: 4560,
    dependsOn: ['CNT-022'],
    goal:
      'Input 5: the partner checks and edits a course\'s word list in Studio. The list may hold thousands of words, so it is paged and searched on the server and never loaded whole.',
    acceptance: [
      'On the course\'s Studio page, a Words section: 50 rows a page, search by phrase or translation, a "missing translation" filter, inline edit of the translation and note, add and delete. Every read and write goes through RPCs that check the course\'s editor.',
      'Bulk import from a CSV or TSV file (phrase, translation, note): a preview with the rows refused and why, then one write. A re-import updates by phrase_key, never duplicates.',
      'With 5,000 words on the local stack: the first page renders in under 1 s locally and the page\'s JS does not grow with the list (measured).',
      'The Studio Guide article for the course page is updated in the same commit (0206 Decision 11).',
      'Measured at 360px and 1280px; a docs/ui-decisions.md entry; `npm run check && npm test` exit 0.',
    ],
    notes: '',
  },
  {
    key: 'VOC-003',
    title: 'Vocabulary: translation from the course list, then a benchmarked AI call',
    milestone: 'M4',
    epic: 'VOC',
    type: 'task',
    rank: 4570,
    dependsOn: ['VOC-002', 'CNT-022', 'OPS-063'],
    goal:
      'Input 6: a new word is translated from the course\'s own list, then the cache, then an AI call that gets the phrase and the sentence it was highlighted in, and returns one short Russian translation for that meaning.',
    acceptance: [
      'Benchmark first: 100 phrases from the authored courses with their sentences (idioms, phrasal verbs, words with several meanings, a typo, a Russian selection, an offensive word), run on Claude Haiku 5.5 and Claude Sonnet 5.5. A table of wrong or ambiguous answers per model and the cost per 1,000 words. The owner picks the model and signs off on the instruction before it goes live (the 0261 precedent).',
      'If the benchmark shows ambiguity errors that context does not fix, the card stops and lays out Wiktionary candidates (input 6) as an option, with its licence terms.',
      'Each call is written to provider_usage_events as its own feature and counted against the daily cap from VOC-001. The request carries no user id.',
      'A failed, refused or capped call never blocks the word: it shows "translation pending", a retry sweep runs idempotently, and the learner can type their own.',
      'Tests cover list hit, cache hit, miss, failure, cap and a learner\'s own translation surviving a later sweep.',
      '`npm run check && npm test` exit 0.',
    ],
    notes: 'A new model call and cost: stop and ask at the plan.',
  },
  {
    key: 'VOC-004',
    title: 'Vocabulary: pronunciation in a General American voice',
    milestone: 'M4',
    epic: 'VOC',
    type: 'task',
    rank: 4580,
    dependsOn: ['VOC-002', 'OPS-063'],
    goal:
      'Input 7: the original phrase, never the translation, is spoken by a young female General American voice. Audio is generated when a learner first adds a phrase, stored once in Supabase Storage and shared by every learner with that phrase. ▶ plays it with a plain audio element.',
    acceptance: [
      'At least 3 en-US young female voices from the provider (assumed F) are rendered on the same 10 phrases; the owner picks one by ear, and the voice name is recorded in the decision file.',
      'Generation runs on the server after the word is saved, never in the learner\'s request path. It is idempotent per (phrase_key, voice), and written to provider_usage_events as its own provider.',
      'Nothing is generated for an author list. The size per clip and the projected storage at 10,000 phrases are printed against the 1 GB Free plan storage.',
      'A failed generation leaves the word without ▶, and a retry sweep fills it in. Playback works on iOS Safari and Android Chrome (owner, on real phones; cells not run read "not tested").',
      '`npm run check && npm test` exit 0.',
    ],
    notes: 'A new provider and a secret: stop and ask at the plan.',
  },
  {
    key: 'VIS-009',
    title: 'Vocabulary and Quiz: design of the save bar, the notebook\'s Vocabulary, and the three Quiz modes',
    milestone: 'M4',
    epic: 'VIS',
    type: 'task',
    rank: 4590,
    dependsOn: ['VOC-001'],
    goal:
      'Every new surface, drawn before it is built: the lesson save bar with translation and ▶; the notebook\'s two parts; the Quiz entry on My learning; the Quiz hub with course chips; Study\'s flip card; Test\'s question types and result; Match\'s grid, timer and personal best. Quizlet is the reference for the modes, not for the look.',
    acceptance: [
      'Artboards for each surface at 360px and 1280px, light and dark, EN and RU, on the owner\'s canvas, using existing tokens only. The owner picks before VOC-005 to VOC-010 start.',
      'States drawn: an empty Vocabulary (the invitation, no Quiz), a word with translation pending, a word with no audio, a long own note marked as not in the Quiz, fewer words than a mode needs, all words known in Study, a perfect Test, a new personal best.',
      'A docs/ui-decisions.md entry recording the picks.',
    ],
    notes: 'Visual design gets its own card (VIS) by the owner\'s standing rule.',
  },
  {
    key: 'VOC-005',
    title: 'Lessons: highlighting saves to Vocabulary, with the 5-word limit',
    milestone: 'M4',
    epic: 'VOC',
    type: 'task',
    rank: 4600,
    dependsOn: ['VOC-003', 'VOC-004', 'VIS-009'],
    goal:
      'Inputs 1 and 3: the selection save bar (PROG-023) and the strip button\'s form (PROG-022) save to Vocabulary, with the sentence the phrase sits in. Over the limit, the bar says "Pick up to 5 words" and saves nothing. After saving, the bar shows the translation and ▶ when they are ready, plus Undo.',
    acceptance: [
      'selectionPhrase gains the word rule and returns the context sentence (Phase 1 item 3). The rule\'s tests cover each VOC-001 example, and the existing 0254 cases still pass.',
      'The bar shows "translation pending" until the lookup answers, then the translation; ▶ appears when audio exists. Undo calls vocab_delete.',
      'Signed-out visitors still see no save control (0246). Russian text is saved like anything else (0253 Decision 4).',
      'The free lesson\'s first load is measured before and after (`npm run budget:local`); the translation and ▶ load on tap; no budget is raised (assumed G).',
      'Playwright runs the selection from code in WebKit and Chromium (the 0253 method); the phone matrix is the owner\'s, and cells not run read "not tested". Measured at 360px; a docs/ui-decisions.md entry; `npm run check && npm test` exit 0.',
    ],
    notes: '',
  },
  {
    key: 'VOC-006',
    title: 'Notebook: two parts, Fixes and Vocabulary',
    milestone: 'M4',
    epic: 'VOC',
    type: 'task',
    rank: 4610,
    dependsOn: ['VOC-002', 'VOC-004', 'VIS-009'],
    goal:
      'Inputs 2, 3 and 4: /my/notebook has two parts. Vocabulary lists the learner\'s words (phrase, translation, ▶, example sentence, course chips) with edit translation and delete. Fixes is as today, plus a "+" that adds the Better line when it fits the limit, and highlighting inside a longer Better line.',
    acceptance: [
      'NOTEBOOK_TABS becomes fixes | vocabulary, and old ?tab= values (phrases, to-try) land on Vocabulary. Said phrases and To try no longer show; the copy from voice analysis is untouched (input 2).',
      'Long own notes show marked "not in the Quiz" and can be shortened by the learner, which brings them in.',
      '"+" on a fix calls vocab_add_from_fix. A Better line over the limit shows no "+", only a hint to highlight part of it, which saves through the same rule as VOC-005.',
      'The teacher\'s view (PROG-020) shows Fixes only (assumed D); the link statement and the Studio Guide article stay true, changed in the same commit if not. The .txt download (PROG-019) gains Vocabulary.',
      'The page reads words a page at a time (a learner with 2,000 words is in the fixtures). Measured at 360px and 1280px, EN and RU, light and dark; `npm run budget:local` before and after; a docs/ui-decisions.md entry; `npm run check && npm test` exit 0.',
    ],
    notes: '',
  },
  {
    key: 'VOC-007',
    title: 'Quiz: the entry on My learning and the hub at /my/quiz',
    milestone: 'M4',
    epic: 'VOC',
    type: 'task',
    rank: 4620,
    dependsOn: ['VOC-002', 'VIS-009'],
    goal:
      'Input 8: My learning gains a Quiz entry. With no words it is an invitation to highlight words in a lesson; with words it opens /my/quiz, where course chips pick the words and three buttons start Study, Test and Match.',
    acceptance: [
      'Guarded exactly like /my (a signed-out visitor goes to /login?next=/my/quiz).',
      'Each mode states its minimum and is disabled below it, with the reason: Study 1 word, Test 4 (multiple choice needs 3 wrong answers), Match 6. Long own notes and words with no translation are not counted.',
      'The entry adds one call to /my and does not slow its first load: measured before and after.',
      'Measured at 360px and 1280px, EN and RU; a docs/ui-decisions.md entry; `npm run check && npm test` exit 0.',
    ],
    notes: '',
  },
  {
    key: 'VOC-008',
    title: 'Quiz: Study, flip cards in rounds',
    milestone: 'M4',
    epic: 'VOC',
    type: 'task',
    rank: 4630,
    dependsOn: ['VOC-007'],
    goal:
      'Input 9: a flip card shows English and ▶ on the front and Russian on the back. "Know it" and "Still learning" sort it, and each round repeats the cards still being learned until all are known. The state is stored as the word\'s box (0 / 1), so Leitner can take it over later (input 10).',
    acceptance: [
      'Answers go through vocab_set_box; reloading mid-round resumes with the cards still being learned. Order is a seeded shuffle (0007).',
      'The end of the last round says how many words are known, and offers Study again or Test.',
      'Works with keyboard only (Space flips, 1 and 2 answer) and with a screen reader announcing the back side.',
      'Measured at 360px (`npm run viewport360`), EN and RU, light and dark; a route budget set from the measurement; a docs/ui-decisions.md entry; `npm run check && npm test` exit 0.',
    ],
    notes: '',
  },
  {
    key: 'VOC-009',
    title: 'Quiz: Test, ten questions with a score',
    milestone: 'M4',
    epic: 'VOC',
    type: 'task',
    rank: 4640,
    dependsOn: ['VOC-007'],
    goal:
      'Input 9: 10 questions (fewer if the learner has fewer words) mixing multiple choice in both directions and typing the English for a Russian prompt. The score and the wrong answers show at the end and are not saved.',
    acceptance: [
      'lib/vocabulary/test.ts builds a test from the learner\'s words: wrong options come from their other words in the same filter, never from an author list; it is deterministic for a seed (0007) and tested.',
      'Typed answers are checked with the slots normalisation (0014, 0015) against the phrase; Russian is never typed (input 9).',
      'Test answers never change a word\'s box (input 10). Nothing about the test is stored.',
      'Measured at 360px, EN and RU, light and dark; keyboard-only run; a docs/ui-decisions.md entry; `npm run check && npm test` exit 0.',
    ],
    notes: '',
  },
  {
    key: 'VOC-010',
    title: 'Quiz: Match, six pairs against the clock',
    milestone: 'M4',
    epic: 'VOC',
    type: 'task',
    rank: 4650,
    dependsOn: ['VOC-007'],
    goal:
      'Input 9: 6 English–Russian pairs on a grid; the learner taps one side, then its match. The timer runs, a wrong tap adds a second, and the personal best per course filter is kept in browser storage (assumed E). No leaderboards.',
    acceptance: [
      'Pairs are picked from the learner\'s words in the filter with a seeded shuffle (0007); two words with the same translation never share a round.',
      'Whether MatchingRenderer is reused or a game grid is built is decided from Phase 1 item 5 and written in the evidence.',
      'Match never changes a word\'s box (input 10). The best-time store is versioned and never throws (the ANON-002 pattern), with a test.',
      'Measured at 360px, EN and RU, light and dark; keyboard-only run; a docs/ui-decisions.md entry; `npm run check && npm test` exit 0.',
    ],
    notes: '',
  },
  {
    key: 'VOC-011',
    title: 'Quiz: Leitner boxes in Study (after the MVP)',
    milestone: 'M4',
    epic: 'VOC',
    type: 'decision',
    rank: 4660,
    dependsOn: ['VOC-008'],
    goal:
      'Input 10, the owner\'s open question: does Leitner fit the Quizlet approach? It does in principle: Quizlet\'s own flashcards offer spaced repetition (Repeat / Hard / Okay / Easy), and Leitner would drive Study only, with Test and Match staying free practice. This card decides box count, intervals, what a wrong answer does and what "due" means, from how learners actually use the MVP.',
    acceptance: [
      'Usage from the MVP is printed first: words per learner, Study sessions per week, the share of words marked known (an admin-only read, no new tracking).',
      'Options with their costs: 5 boxes at 1/3/7/14/30 days, Quizlet\'s four ratings, or keep the MVP. The owner picks; the handoff\'s SRS line is rewritten in the same commit if Leitner goes in.',
      'The build card follows from the pick and is added to backlog.mjs in the commit that records it.',
    ],
    notes: 'Ranked last on purpose; the owner may park it in Hold until the MVP has users.',
  },
```

Dependency graph: VOC-001 → OPS-063, CNT-022, VIS-009; OPS-063 → VOC-002;
CNT-022 → AUTH-031; VOC-002 + CNT-022 + OPS-063 → VOC-003; VOC-002 + OPS-063
→ VOC-004; VOC-003 + VOC-004 + VIS-009 → VOC-005; VOC-002 + VOC-004 + VIS-009
→ VOC-006; VOC-002 + VIS-009 → VOC-007 → VOC-008, VOC-009, VOC-010; VOC-008 →
VOC-011. No cycles; ranks follow the graph.

Not carded: streaks, XP, reminders and leaderboards; speaking exercises;
voicing translations; a teacher seeing a student's Vocabulary; using other
courses' word lists for lookup; a Cambridge licence; signed-out saving.
