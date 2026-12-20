import { saveRefusals } from "./selectionSaveCopy";
import type { WordFormStrings } from "./WordForm";

/**
 * PROG-022 (docs/decisions/0248) — the lesson's "Add a phrase" dialog. English, like the rest of
 * the lesson chrome (docs/decisions/0080 Decision 5), with no toggle. Only NotebookStripDialog
 * imports this, so it ships in the chunk fetched on the first tap, never on the lesson's first
 * load.
 *
 * VOC-005 (docs/decisions/0338): it saves to Vocabulary, under the word rule. "Pick up to 5 words"
 * is the canvas's wording for a selection; the form says which limit was hit.
 *
 * New copy, pending owner/partner review.
 */
export const lessonNoteCopy = {
  title: "Add a phrase",
  lead: "Save a phrase from this lesson to your Vocabulary.",
  from: "From:",
  added: "Added to your Vocabulary",
  alreadySaved: "Already in your Vocabulary",
  openNotebook: "Open your notebook",
  addAnother: "Add another",
  close: "Close",
  signIn: "Sign in again",
  form: {
    phraseLabel: "Phrase",
    phraseHint: "Up to 5 words and 40 characters.",
    noteLabel: "Note (optional)",
    noteHint: "Up to 500 characters. Your Vocabulary holds up to 1,000 words.",
    save: "Save",
    saving: "Saving…",
    errors: {
      empty: "Write a phrase.",
      too_long: "The phrase is longer than 40 characters.",
      too_many_words: "Pick up to 5 words.",
      note_too_long: "The note is longer than 500 characters.",
      ...saveRefusals,
    },
  } satisfies WordFormStrings,
};
