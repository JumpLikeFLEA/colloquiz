import * as z from "../../zod";
import { VOCAB_TRANSLATION_MAX } from "../phrase";
import { promptSafeText } from "../../voice/analysis/request";

/**
 * What one Vocabulary translation call sends and accepts (VOC-003, docs/decisions/0335; VOC-013,
 * 0346: the same call also returns a short English meaning and a second example).
 *
 * The request carries the phrase and the sentence it was highlighted in, never a user id, a
 * course or a lesson (privacy policy 1.19 section 5). The extras call (a word that already has a
 * translation) also carries that translation when it came from the course list or an earlier call,
 * never a learner's own (0346 Decision 1). The instruction is
 * prompts/vocab-translation/translate-<TRANSLATION_INSTRUCTION_VERSION>.md.
 */

/** The owner signed off on v3 with Haiku 5.5, 2026-12-22 (0346); v1 before it (0335). */
export const TRANSLATION_INSTRUCTION_VERSION = "v3";

export const TranslationAnswerSchema = z.object({
  translation: z.string().nullable(),
  meaning: z.string().nullable(),
  example: z.string().nullable(),
});
export type TranslationAnswer = z.infer<typeof TranslationAnswerSchema>;

/**
 * A phrase with any Cyrillic letter is never sent (0335 What it shows 3: on the benchmark, Haiku
 * echoed or translated Russian into English). The same range as vocab_pending_translations'
 * `[Ѐ-ӿ]`, U+0400 to U+04FF written as the characters themselves (migration 138).
 */
export function hasCyrillic(text: string): boolean {
  return /[Ѐ-ӿ]/.test(text);
}

/**
 * The user message: data inside tags, angle brackets removed so the text cannot close a tag. A
 * known translation (the extras call) goes last.
 */
export function buildTranslationMessage(phrase: string, context: string | null, translation: string | null = null): string {
  let m = `<phrase>${promptSafeText(phrase)}</phrase>`;
  if (context) m += `\n<sentence>${promptSafeText(context)}</sentence>`;
  if (translation) m += `\n<translation>${promptSafeText(translation)}</translation>`;
  return m;
}

/**
 * The model's answer as stored, or null when there is nothing usable: no translation, an empty
 * one, one over the column's 100 characters, or several offered at once (a newline). Whitespace
 * is collapsed; a trailing full stop is dropped (a word list is not a sentence).
 */
export function cleanTranslation(answer: Pick<TranslationAnswer, "translation">): string | null {
  if (answer.translation === null) return null;
  if (/[\r\n]/.test(answer.translation)) return null;
  const t = answer.translation.replace(/\s+/g, " ").trim().replace(/\.$/, "").trim();
  if (t.length === 0 || t.length > VOCAB_TRANSLATION_MAX) return null;
  return t;
}
