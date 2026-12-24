import type { TranslationOutcome } from "./pipeline";

/**
 * The server log line for a translation asked for on save that did not come back, or null when
 * there is nothing to say. `translateWord` never throws for these: the switch being off, the cap
 * and a refused call all just leave the word pending, so without a line a word that never gets a
 * translation leaves no trace. Carries the reason only, never the phrase or the word's id.
 */
export function outcomeNote(out: TranslationOutcome): string | null {
  switch (out.kind) {
    case "off":
      return "off (VOCAB_TRANSLATION_MODE is not on)";
    case "capped":
      return "daily cap reached";
    case "no_answer":
      return "no usable answer";
    case "failed":
      return `call failed (${out.code})`;
    case "done":
    case "skipped":
    case "not_sent":
      return null;
  }
}
