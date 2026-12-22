import { phraseKey } from "../notebook/phraseKey";
import { vocabContext } from "./phrase";

/**
 * VOC-013 (docs/decisions/0345 Decision 3, 0346): a Vocabulary word's short English meaning and
 * second example sentence, the rules migration 143 stores them by. SQL decides
 * (vocab_meaning_error, vocab_example_error); this mirrors them so the server drops a bad value
 * before the write. The cases both sides assert are the "extras cases" block in
 * supabase/verify/143_vocab_meaning_example.sql, and extras.test.ts checks the two limits against
 * the migration's functions.
 *
 * A value that fails is dropped (null), never truncated.
 */

/** vocab_meaning_max() in migration 143. */
export const VOCAB_MEANING_MAX = 60;
/** vocab_example_max() in migration 143. */
export const VOCAB_EXAMPLE_MAX = 120;

export type MeaningError = "empty" | "too_long";
export type ExampleError = "empty" | "too_long" | "phrase_missing" | "same_sentence";

const chars = (s: string) => [...s].length;

/** _vocab_extra_text: null for null, a line break or nothing; else whitespace run to one space, trimmed. */
export function extrasText(value: string | null | undefined): string | null {
  if (value == null || /[\r\n]/.test(value)) return null;
  const t = vocabContext(value);
  return t === "" ? null : t;
}

/** _vocab_fold: lower case, typographic apostrophes straight, no trim. */
function fold(s: string): string {
  return s.replace(/[‘’ʼ]/g, "'").toLowerCase();
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function meaningError(value: string | null | undefined): MeaningError | null {
  const t = extrasText(value);
  if (t === null) return "empty";
  if (chars(t) > VOCAB_MEANING_MAX) return "too_long";
  return null;
}

/**
 * A call's example: the phrase (its phrase_key) at word boundaries, a letter, digit or apostrophe
 * on either side breaking the match, and not the saved sentence.
 */
export function exampleError(value: string | null | undefined, phrase: string, context: string | null): ExampleError | null {
  const t = extrasText(value);
  if (t === null) return "empty";
  if (chars(t) > VOCAB_EXAMPLE_MAX) return "too_long";
  const key = phraseKey(phrase);
  const re = new RegExp(`(^|[^\\p{L}\\p{N}'])${escapeRe(key)}($|[^\\p{L}\\p{N}'])`, "u");
  if (key === "" || !re.test(fold(t))) return "phrase_missing";
  if (context !== null && fold(t) === fold(vocabContext(context))) return "same_sentence";
  return null;
}

/** The meaning as stored, or null when it fails its rule. */
export function cleanMeaning(value: string | null | undefined): string | null {
  return meaningError(value) === null ? extrasText(value) : null;
}

/** The example as stored, or null when it fails its rule. */
export function cleanExample(value: string | null | undefined, phrase: string, context: string | null): string | null {
  return exampleError(value, phrase, context) === null ? extrasText(value) : null;
}
