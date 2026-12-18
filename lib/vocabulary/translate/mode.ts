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

/** The owner's pick, 2026-12-19 (0335): Haiku 5.5 with instruction v1. */
export const DEFAULT_VOCAB_TRANSLATION_MODEL = "claude-haiku-5-5";

/** A retired id is a changed variable, not a deploy. */
export function vocabTranslationModel(env: Record<string, string | undefined> = process.env): string {
  return env.VOCAB_TRANSLATION_MODEL?.trim() || DEFAULT_VOCAB_TRANSLATION_MODEL;
}
