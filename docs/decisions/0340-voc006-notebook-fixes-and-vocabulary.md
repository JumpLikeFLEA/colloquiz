# 0340 — VOC-006: the notebook has two parts, Fixes and Vocabulary

2026-12-21, VOC-006 (#427), run under `--no-approval`. Builds on 0331 (inputs 2, 3 and 4), 0332
(the model, the word rule, section 4's move of own notes), 0334, 0338 (VOC-005), 0339 (VOC-012)
and the VIS-009 canvas (docs/ui-decisions.md, "Vocabulary and Quiz design picks"; the
`Vocabulary` board). Every item below was decided unattended, with what would reopen it.

## What was built

- `/my/notebook` has two tabs, **Fixes | Vocabulary**; Vocabulary is the default (no `?tab=`).
  `?tab=fixes` is Fixes and any other value, `phrases` and `to-try` included, is Vocabulary, so
  every old link and bookmark lands on the part that replaced it. The three lesson links
  (NotebookStripButton, NotebookStripDialog, SelectionSaveChip) ask for Vocabulary; their URLs are
  unchanged (`/my/notebook?course=…`). To try and the said phrases are gone from the page.
- **Vocabulary reads `my_vocabulary` (136) a page at a time.** Two calls: one unfiltered with
  `p_limit => 1` on every load, whose `total` and `courses` are the chips, both counts and the
  record; and, on the Vocabulary tab only, the page shown: the chosen course, `p_limit => 50`, and
  the `?before=` cursor.
- **A row** (the canvas): the phrase (violet, bold), its translation, or "Translation on its way"
  with the always-open field to type one (VIS-009 pick); the sentence it came from in italics; the
  note in a muted box; the source line; Edit and Delete. An imported own note over the rule shows
  "Not in the Quiz: over 5 words" and "Shorten it" in place of Edit. No ▶ (0338 item 1).
- **Edit** is one form: the phrase with a "n words of 5 · n / 40" counter, the translation (clear
  it to get a new one) and the note, through `vocab_edit`. **Shorten it** is the same form for a
  long note: it shows the old text, keeps it as the note unless the word has one, and asks for up to
  5 words (0332 4.2). A word that comes back without a translation goes to VOC-003's request path
  after the answer, as the lesson's typed form does; this is the only way an imported word is ever
  sent (policy 1.19, 138's sweep skips imports).
- **Fixes:** "+ Vocabulary" beside a Better line that fits the word rule, through
  `vocab_add_from_fix`. A longer one shows the canvas's hint instead, and highlighting part of it
  offers that part (the Save chip's rule, `selectionWord`).
- **The record** is three numbers: lessons completed, recordings sent, words saved
  (`my_vocabulary`'s total over every course). Phrases said is gone with the said rows.
- **The .txt download** lists Vocabulary (phrase, translation, sentence, note; the long note marked)
  and Fixes. Own notes are not listed. Its Vocabulary comes from one `my_vocabulary(p_limit =>
  1000)` call and the download fails rather than shortens if a second page exists (0334 item 8).
- **Teacher side:** `teacherView.ts` and `LinkedNotebook.tsx` lose their said branches (141 returns
  none). The learner lines that still named said phrases (`myCopy.notebookLead`, the empty
  notebook's body, the page lead) now name words and fixes. The Studio Guide already said "fixes
  and AI summaries" (VOC-012), so it is unchanged.
- **Migration 142** revokes EXECUTE on `notebook_add_note` and `notebook_edit_note` from
  `authenticated`. The functions are kept and the service role still has EXECUTE (0332 4.1).
  `supabase/verify/112_notebook.sql` grants them back inside its own rolled-back transaction, so it
  still proves their bodies. 142's own script proves the revoke, with the service role and
  `vocab_add` as positive controls.

## Decided unattended

1. **Tab order and names.** Fixes, then Vocabulary, as the card and the canvas order them. The RU
   names are the canvas's, «Ошибки» and «Словарь». The RU file headings keep «ИСПРАВЛЕНИЯ».
   Revisit if the partner prefers «Исправления» on the tab, which is the gentler word.
2. **The course chips stay where 0240 put them**, above the tabs, shared by both parts, with no
   counts. The canvas draws them under the tabs with counts on Vocabulary only. Moving them would
   change Fixes too, and the counts are already on the tabs. The chips are the union of the fixes'
   courses and Vocabulary's.
3. **Paging is keyset links**, "Older words →" and "← Newest words", no page numbers and no client
   JS (the filters' rule, 0240). `my_vocabulary` pages only backwards from a cursor, so a page
   number would need a second count. A stale cursor shows "No older words." with the way back.
4. **"+" adds the whole Better line, only when it fits** (the card). The canvas's example adds one
   changed run of a longer line ("a bit of a mess"). That is not what the marked runs are:
   `changedWords` splits that correction into "a" and "of a". So it is not built, and the
   highlight covers it. The canvas's "Adds … to Vocabulary" line is the "+" button's accessible
   name rather than a visible line, since it would repeat the line just above it.
5. **The highlight offers an inline button under the line**, not the lesson's floating chip. The
   button stays after the selection collapses, because tapping it collapses the selection on a
   phone. Text over the rule shows "Pick up to 5 words".
6. **Two states for a missing translation.** "Translation on its way" only when something will
   fetch one. An imported word or a phrase with Cyrillic in it says "No translation yet": 138's
   sweep skips both, and nothing sends them until the learner edits them. Both get the field to
   type one.
7. **Truthful empty state.** The canvas's "with a translation and its sound, and then you can
   practise it in the Quiz" becomes "with a translation". The "Practise these words in the Quiz"
   link is left out. Neither the sound (VOC-004) nor the Quiz (VOC-007) exists yet.
8. **"Add a phrase" stays on the page**, saving to Vocabulary through the lesson dialog's WordForm
   with no lesson: a `typed` word with no course, shown under All courses only. 0332 left it to
   this card ("if VOC-006 keeps one"); dropping it would have removed a way to save a word.
9. **Own notes are parsed but not shown.** Until the owner runs `_vocab_import_own_notes()`, they
   sit in `notebook_entries`, out of sight, and they no longer keep the notebook out of its empty
   state. `parseNotebook` skips a said row silently, as a retired kind rather than a disagreement.
10. **The lesson document is no longer read.** To try needed it. The recordings' link needs only
    whether the published version read under the session, so the embed is now `(id)` and
    `ReadableLesson.document` became `readable`.
11. **`noteForm.ts` is left as is.** `noteFormError` is now used only by its tests, but the same
    tests pin `noteLength`, which Vocabulary uses, and 112's functions still exist for the service
    role. NoteForm, `saveNote` and the own and said confirmations are removed.

## Not done here

- **The own-note import:** the owner runs `_vocab_import_own_notes()` (VOC-002) on hosted.
- ▶ and "No sound yet": VOC-004. The Quiz link: VOC-007.

## Hosted (2026-12-21)

Applied after the push deployed b43dbe2 (applied earlier, the live page's own-note form would
have failed), through the gate:
- Local: 142 applied twice, exit 0 both times. Verify PASS: 142 (14 asserted cells), 112 (115),
  115 (12), 136 (105 cells), 141 (13), 119. `npm run check` exit 0; `npm test` 320 files, 3820
  tests passed.
- Print rule: latest before 142 is 141; `delete_my_account` latest in 136, not re-emitted.
- Hosted before: migration list ends at 141 with 142 local only; `notebook_add_note` and
  `notebook_edit_note` exist, EXECUTE authenticated true, anon false, service_role true.
- Applied with `db query --linked -f`, recorded with `migration repair --status applied 142`.
- Hosted after: 142 recorded; both functions authenticated false, anon false, service_role
  true; `vocab_add`, `vocab_edit`, `notebook_delete_entry`, `my_notebook` unchanged (true).
- Verify 142 on hosted: the unmodified script exits 0; the raising copy (the 140 precedent)
  prints `VOC-006 PASS: 142 full protocol (14 asserted cells)`. Afterwards 0 v142 users, 0
  seeded words, 0 seeded entries.

## Revisit when

- VOC-004 lands (▶ on a row); VOC-007 lands (the "Practise these words in the Quiz" link, the
  canvas's empty-state promise).
- The import has run on hosted and no own row is left: `OwnEntry` and its parsing can go.
- Learners page deep into a full Vocabulary and ask where they are (page numbers, a search).
