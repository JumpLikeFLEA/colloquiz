# 0338 — VOC-005: the Save chip and the typed form save to Vocabulary

2026-12-20, VOC-005 (#426), run under `--no-approval`. Builds on 0331 (inputs 1 and 3), 0332
(the word rule, section 3; the caps, section 5; shared and private, 4.4), 0334, 0335 (VOC-003's
request path) and the VIS-009 canvas (docs/ui-decisions.md, "Vocabulary and Quiz design picks").
Every item below was decided unattended, with what would reopen it.

## What was built

- **The sentence.** `readLessonSelection` returns a `sentence` beside `text`/`before`/`after`: the
  nearest block (`p, li, td, th, dd, dt, blockquote, figcaption, h1–h6`, else the start's own
  element) gives its `textContent` and the selection's offsets in it, and
  `lib/vocabulary/sentence.ts` `lessonSentence` cuts the sentence: from the boundary before the
  start to the one after the end, a boundary being `. ! ? …` (plus closing quotes or brackets)
  before whitespace or the end, or a line break; whitespace normalised as stored (`vocabContext`);
  over 400 characters, a window of whole words around the selection.
- **The rule beside `selectionPhrase`.** `lib/vocabulary/selectionWord.ts` takes
  `selectionPhrase`'s phrase (its return value unchanged, 0331 ruling 4) and applies
  `phraseError`: `empty` hides the chip, `too_long` / `too_many_words` (and `selectionPhrase`'s own
  200-character `too_long`) are the chip's "Pick up to 5 words", which saves nothing.
- **The writes.** `saveSelectedPhrase` → `vocab_add(p_phrase, p_context = the sentence,
  p_lesson)`; Undo → `vocab_delete`; the inline note and a typed translation → `vocab_edit`
  (sending the phrase and note as the chip holds them, since it replaces both). The typed form
  (`WordForm`, the "Add a phrase" dialog) → `vocab_add` with no sentence: the word is `typed` and
  its translation private (0332 4.4).
- **The translation on tap.** A save that answers `needs_translation` makes a second call,
  `translateSavedWord(id)`: it reads the word under the learner's session (RLS shows only their
  own, so another learner's id is `not_found` before the service role is reached), then runs
  VOC-003's `translateVocabWord`, then reads the word again. The chip shows "Translation on its
  way" until that answers. The typed form sends its word to the same path through `after()`, so
  the dialog never waits. `translate/server` is imported inside the action, not at the top: it
  keeps `server-only` and the service role out of the module the client reference names, and out
  of the jsdom component tests, which cannot resolve `server-only` (the first `npm test` run of
  this card: 3 files failed on it).

## Decided unattended

1. **No ▶ and no "No sound yet".** VOC-004 is deferred until the speech provider is settled
   (owner, 2026-12-19, backlog note: "VOC-005 or VOC-006 … ship with no ▶ until this card
   lands"). The canvas's "No sound yet" is left out too: without a provider it would be true
   forever. VOC-004 adds both. Acceptance line 2's "▶ appears when audio exists" is therefore met
   with no audio existing; it is not evidence that ▶ works.
2. **A phrase already in Vocabulary** shows "Already in your Vocabulary", with the translation and
   Add a note but **no Undo**: `vocab_add` returns the existing word unchanged, and Undo would
   delete a word this tap did not add (with the learner's note). The dialog says the same line
   instead of "Added". Revisit if learners want to remove a word from the chip regardless.
3. **A sentence that does not hold the phrase** (a selection running from one block into the
   next, whose extended phrase the start block's sentence lacks) is sent as no sentence, so the
   word is saved as `typed` instead of being refused with `phrase_not_in_context`. Checked in the
   action with `phraseInSentence`, 136's `strpos(_vocab_fold(context), phrase_key)` mirrored.
4. **"Add a note" opens in the chip**, as the canvas's note state draws it (label, textarea,
   "n / 500", Cancel and "Save note"), not the dialog's edit mode (PROG-023, 0254), which is
   removed: one place to edit, and the chip already holds the word. The chip's idle timer waits
   while the note is open. Cancel is named "Cancel", not "Close", so it is not confused with the
   chip's X.
5. **The typed translation has a Save button**, shown once something is typed, beside the field
   the canvas draws (Enter also submits). The canvas draws the field alone; on a phone a submit
   key on the keyboard is not discoverable enough.
6. **The ready button says "Save to Vocabulary"** (the canvas), no longer `Save “phrase”`. The
   saved panel shows the phrase.
7. **The "Vocabulary" link goes to `/my/notebook?course=…`**, as "Notebook" did: the notebook's
   Vocabulary part is VOC-006. Until VOC-006 ships, a saved word is not listed there; 0331 ruling
   11 already has the two ship in one push (the own-notes import runs after it).
8. **The typed form's errors**: "The phrase is longer than 40 characters." and "Pick up to 5
   words." separately (the chip uses the one canvas line for both, 0332 section 3). The cap is
   "Your Vocabulary is full. It holds 1,000 words. Delete some to save new ones." (the canvas's
   full state, as one line in the dialog).
9. **WordForm is a new component**, not NoteForm made generic: NoteForm stays the notebook page's
   own-note form, which VOC-006 retires, so it is not worth widening for one more card.
10. **The signed-in lesson gets a budget entry.** `scripts/budget.ts` had no signed-in lesson
    route. The card's "no budget is raised" is held by adding one at the figure measured BEFORE
    this card's change (344.7 KB, 352,951 B, local stack), so the after figure has to fit it.
    Its signature guard is off: the before run already found `@supabase/ssr` in a chunk of the
    signed-in lesson (the player's browser client), which the handoff allows signed in; the
    signed-out entry keeps the guard. Proposed card: an allow-list per entry, so the signed-in
    lesson can still be guarded against Recharts and KaTeX.
11. **What loads on tap, to stay under it.** The first after-run measured 346.9 KB (355,252 B,
    +2,301 B). Three splits brought it back under: the saved panel is a `next/dynamic` chunk
    fetched when a selection first becomes saveable (346.0 KB, 354,269 B); the panel's strings
    moved into that chunk (`savedWordCopy.ts`; 345.8 KB, 354,062 B); the selection rules
    (`selectionWord`, `lessonSentence`, and with them `selectionPhrase`) load on the first
    `selectionchange`, and `readLessonSelection` takes the cut as a parameter (344.7 KB, 352,923
    B: 28 B under the before figure). A selection made before the rules arrive is read again
    when they do. All figures `npm run budget:local`, local stack, printed in the runs.

## Revisit when

- VOC-004 lands (▶, "No sound yet").
- VOC-006 lands: the chip's "Vocabulary" link should open the Vocabulary part.
- The sentence cut proves wrong in real lessons (abbreviations split a sentence; a table cell is
  the block).
