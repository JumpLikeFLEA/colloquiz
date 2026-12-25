import { fixRows } from "../notebook/fixes";
import { newestFirst } from "../notebook/newest";
import type { FixEntry, NotebookEntry } from "../notebook/types";
import type { VocabWord } from "../notebook/vocabulary";

/** Words the Notebook block on /my lists, newest first, and fixes (docs/decisions/0362). */
export const PREVIEW_WORDS = 4;
export const PREVIEW_FIXES = 3;

export type NotebookPreview = { words: VocabWord[]; fixes: FixEntry[] };

/**
 * The Notebook block's preview from what `my_vocabulary` (136) and `my_notebook` (112) returned:
 * the 4 newest words and the 3 newest fixes, through the Fixes tab's own rule (lib/notebook/fixes),
 * so the block and /my/notebook never disagree about which fixes come first.
 */
export function previewFrom(words: readonly VocabWord[], entries: readonly NotebookEntry[]): NotebookPreview {
  return {
    words: newestFirst(words, (w) => w.createdAt).slice(0, PREVIEW_WORDS),
    fixes: fixRows(entries).slice(0, PREVIEW_FIXES),
  };
}
