/**
 * VOC-005 (docs/decisions/0338) — the Save chip's strings. English; the Russian is
 * ./selectionSaveCopyRu.ts (docs/decisions/0364). Its own small module because it ships on the signed-in learner's
 * first load; the dialog's strings stay in lessonNoteCopy, in the dialog's lazy chunk.
 *
 * The wording is the VIS-009 design canvas's (docs/ui-decisions.md, "Vocabulary and Quiz design
 * picks": its copy is the approved starting copy). Lines the canvas does not draw (the refusals,
 * the removed line) are PROG-023's, with "notebook" become "Vocabulary".
 *
 * The save refusals are the dialog's own wording too: lessonNoteCopy reads them from here, so the
 * two cannot drift.
 */
export const saveRefusals = {
  word_cap: "Your Vocabulary is full. It holds 1,000 words. Delete some to save new ones.",
  not_readable: "This lesson isn't open to you now, so the phrase wasn't saved.",
  unauthenticated: "Your session has ended, so the phrase wasn't saved.",
  not_allowed: "This account can't save words.",
  failed: "Couldn't save. Try again.",
} as const;

export const selectionSaveCopy = {
  save: "Save to Vocabulary",
  saving: "Saving…",
  overLimit: "Pick up to 5 words",
  undo: "Undo",
  removed: "Removed from your Vocabulary",
  full: { title: "Your Vocabulary is full", body: "It holds 1,000 words. Delete some to save new ones.", open: "Open Vocabulary" },
  close: "Close",
  signIn: "Sign in again",
  saveRefusals,
  undoRefusals: {
    unauthenticated: "Your session has ended, so the phrase wasn't removed.",
    failed: "Couldn't remove it. Try again.",
  },
  /** The strip's "Add a phrase" door (NotebookStripButton), here because it ships on the same first load. */
  addPhrase: "Add a phrase",
};
