/**
 * The Vocabulary pronunciation's switch, VOCAB_SPEECH_MODE (VOC-004, docs/decisions/0350).
 * Anything but `on` is `off`, so a missing or misspelt value fails closed: no word is sent to
 * Google until migration 144 is on hosted and the owner turns it on. Off, a word simply has no ▶
 * and the nightly sweep voices it once the switch is on.
 */
export type VocabSpeechMode = "off" | "on";

export function parseVocabSpeechMode(raw: string | null | undefined): VocabSpeechMode {
  return raw?.trim().toLowerCase() === "on" ? "on" : "off";
}

/** The owner's pick by ear, 2026-12-22 (0350 Decision 2). Part of every shared clip's path. */
export const VOCAB_VOICE = "en-US-Chirp3-HD-Leda";
