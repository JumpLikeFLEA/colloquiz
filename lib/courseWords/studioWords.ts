/**
 * AUTH-031 (docs/decisions/0337): the shapes the Studio word-list RPCs return (migration 139)
 * and what their refusals say. Studio chrome is English.
 */

export const WORDS_PAGE_SIZE = 50;

export type WordsFilter = "all" | "missing" | "unchecked";
export const WORDS_FILTERS: WordsFilter[] = ["all", "missing", "unchecked"];

export function parseWordsFilter(v: unknown): WordsFilter {
  return v === "missing" || v === "unchecked" ? v : "all";
}

export type StudioWord = {
  id: string;
  phrase: string;
  translation: string | null;
  note: string | null;
  /** Written in Studio at least once: the partner has checked it. */
  checked: boolean;
  updated_at: string;
};

export type WordsPage = {
  ok: true;
  rows: StudioWord[];
  page: number;
  pages: number;
  page_size: number;
  matching: number;
  counts: { all: number; missing: number; unchecked: number };
  can_write: boolean;
};

export type WordsImportResult = {
  ok: true;
  dry_run: boolean;
  added: number;
  restored: number;
  updated: number;
  unchanged: number;
  refused: number;
  refused_rows: { position: number; phrase: string | null; error: string }[];
  total: number;
};

const MESSAGES: Record<string, string> = {
  forbidden: "You can't change this course's words.",
  not_found: "That word is no longer in the list. Reload the page.",
  duplicate: "That phrase is already in the list.",
  empty: "The phrase is empty.",
  too_long: "The phrase is longer than 40 characters.",
  too_many_words: "The phrase is longer than 5 words.",
  translation_too_long: "The translation is longer than 100 characters.",
  note_too_long: "The note is longer than 500 characters.",
  invalid_shape: "The row has the wrong shape.",
  invalid_filter: "Unknown filter.",
  query_too_long: "The search is longer than 100 characters.",
  not_an_array: "The file could not be read.",
  too_many_rows: "The file has more than 10,000 rows. Split it and import each part.",
};

/** What a refusal code means, for a toast or the import preview. */
export function wordsErrorMessage(code: string | null | undefined): string {
  return (code && MESSAGES[code]) || "Something went wrong.";
}

/** A refused row in the preview: "duplicate" means an earlier row in the same file. */
export function refusedRowMessage(code: string): string {
  return code === "duplicate" ? "The same phrase is on an earlier row." : wordsErrorMessage(code);
}
