/**
 * VOC-005 (docs/decisions/0338) — the saved panel's strings, in the panel's own chunk (it loads
 * when a selection first becomes saveable), not in selectionSaveCopy, which ships on the signed-in
 * lesson's first load. The wording is the VIS-009 canvas's; English lesson chrome (0080 Decision 5).
 */
export const savedWordCopy = {
  saved: "Saved to Vocabulary",
  alreadySaved: "Already in your Vocabulary",
  pending: "Translation on its way",
  typeTranslation: "Or type your own translation",
  translationPlaceholder: "Translation",
  saveTranslation: "Save",
  addNote: "Add a note",
  noteLabel: "Note (optional)",
  saveNote: "Save note",
  savingNote: "Saving…",
  undoing: "Removing…",
  vocabulary: "Vocabulary",
  cancel: "Cancel",
  editRefusals: {
    note_too_long: "The note is longer than 500 characters.",
    translation_too_long: "The translation is longer than 100 characters.",
    not_found: "This word is no longer in your Vocabulary.",
    unauthenticated: "Your session has ended, so it wasn't saved.",
    failed: "Couldn't save. Try again.",
  },
  undo: "Undo",
  close: "Close",
  /** VOC-004: ▶'s name, as the canvas labels it. */
  play: (phrase: string) => `Play ${phrase}`,
};
