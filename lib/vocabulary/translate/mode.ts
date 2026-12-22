/**
 * The Vocabulary translation's switch, VOCAB_TRANSLATION_MODE (VOC-003, docs/decisions/0335).
 * Anything but `on` is `off`, so a missing or misspelt value fails closed: no word is sent to
 * Anthropic until migration 138 is on hosted and the owner turns it on. Off, a word simply stays
 * "translation pending" and the nightly sweep fills it once the switch is on.
 */
export type VocabTranslationMode = "off" | "on";

export function parseVocabTranslationMode(raw: string | null | undefined): VocabTranslationMode {
  return raw?.trim().toLowerCase() === "on" ? "on" : "off";
}

/**
 * The meaning-and-example pass of the nightly sweep, VOCAB_EXTRAS_MODE (VOC-013, 0346 Decision 4).
 * It sends a word's known translation with the call, which privacy policy 1.19 section 5 does not
 * list yet, so it has its own switch, off unless set to `on`, turned on once that line is
 * published. It runs only while VOCAB_TRANSLATION_MODE is on too. The translation call on save
 * does not need it: it sends what it always sent.
 */
export type VocabExtrasMode = "off" | "on";

export function parseVocabExtrasMode(raw: string | null | undefined): VocabExtrasMode {
  return raw?.trim().toLowerCase() === "on" ? "on" : "off";
}

/** The owner's pick: Haiku 5.5 (0335), with instruction v3 since 2026-12-22 (0346). */
export const DEFAULT_VOCAB_TRANSLATION_MODEL = "claude-haiku-5-5";

/** A retired id is a changed variable, not a deploy. */
export function vocabTranslationModel(env: Record<string, string | undefined> = process.env): string {
  return env.VOCAB_TRANSLATION_MODEL?.trim() || DEFAULT_VOCAB_TRANSLATION_MODEL;
}
