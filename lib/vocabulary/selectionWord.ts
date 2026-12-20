import { selectionPhrase } from "../notebook/selectionPhrase";
import { phraseError } from "./phrase";

/**
 * VOC-005 (docs/decisions/0338) — what the Save chip does with a lesson selection: the phrase
 * `selectionPhrase` (0254) takes from it, then the Vocabulary word rule (0332 section 3) beside it.
 * `selectionPhrase` itself is unchanged (0331 ruling 4).
 *
 * - no letter (`selectionPhrase` empty, or the rule's `empty`): the chip stays hidden;
 * - over 200 characters, over 40, or over 5 words: `over_limit`, the chip's "Pick up to 5 words"
 *   (0332 section 3: one message for `too_long` and `too_many_words`), and nothing is saved;
 * - otherwise the phrase, already normalised as `vocabPhrase` would leave it.
 */
export type SelectionWord = { ok: true; phrase: string } | { ok: false; reason: "empty" | "over_limit" };

export function selectionWord(sel: { text: string; before?: string; after?: string }): SelectionWord {
  const picked = selectionPhrase(sel);
  if (!picked.ok) return { ok: false, reason: picked.reason === "empty" ? "empty" : "over_limit" };
  const error = phraseError(picked.phrase);
  if (error === "empty") return { ok: false, reason: "empty" };
  if (error) return { ok: false, reason: "over_limit" };
  return { ok: true, phrase: picked.phrase };
}
