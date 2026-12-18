import { z } from "zod";
import { VOCAB_TRANSLATION_MAX } from "../phrase";
import { promptSafeText } from "../../voice/analysis/request";

/**
 * What one Vocabulary translation call sends and accepts (VOC-003, docs/decisions/0335).
 *
 * The request carries the phrase and the sentence it was highlighted in, never a user id, a
 * course or a lesson (privacy policy 1.19 section 5). The instruction is
 * prompts/vocab-translation/translate-<TRANSLATION_INSTRUCTION_VERSION>.md.
 */

/** The owner signed off on v1, 2026-12-19 (0335). */
export const TRANSLATION_INSTRUCTION_VERSION = "v1";

export const TranslationAnswerSchema = z.object({ translation: z.string().nullable() });
export type TranslationAnswer = z.infer<typeof TranslationAnswerSchema>;

/**
 * A phrase with any Cyrillic letter is never sent (0335 What it shows 3: on the benchmark, Haiku
 * echoed or translated Russian into English). The same range as vocab_pending_translations'
 * `[Ѐ-ӿ]`, U+0400 to U+04FF written as the characters themselves (migration 138).
 */
export function hasCyrillic(text: string): boolean {
  return /[Ѐ-ӿ]/.test(text);
}

/** The user message: data inside tags, angle brackets removed so the text cannot close a tag. */
export function buildTranslationMessage(phrase: string, context: string | null): string {
  const p = `<phrase>${promptSafeText(phrase)}</phrase>`;
  return context ? `${p}\n<sentence>${promptSafeText(context)}</sentence>` : p;
}

/**
 * The model's answer as stored, or null when there is nothing usable: no translation, an empty
 * one, one over the column's 100 characters, or several offered at once (a newline). Whitespace
 * is collapsed; a trailing full stop is dropped (a word list is not a sentence).
 */
export function cleanTranslation(answer: TranslationAnswer): string | null {
  if (answer.translation === null) return null;
  if (/[\r\n]/.test(answer.translation)) return null;
  const t = answer.translation.replace(/\s+/g, " ").trim().replace(/\.$/, "").trim();
  if (t.length === 0 || t.length > VOCAB_TRANSLATION_MAX) return null;
  return t;
}
