import { noteLength } from "../notebook/noteForm";
import { phraseError, VOCAB_NOTE_MAX, VOCAB_TRANSLATION_MAX, vocabPhrase } from "./phrase";

/**
 * VOC-005 (docs/decisions/0338) — the Vocabulary writes from a lesson: the error codes the
 * learner RPCs of migration 136 answer, the form's early check, and how an answer reads.
 * SQL decides; this only lets the form refuse early and say why.
 */
export type WordError =
  | "empty"
  | "too_long"
  | "too_many_words"
  | "note_too_long"
  | "translation_too_long"
  | "word_cap"
  | "not_found"
  | "not_readable"
  | "duplicate"
  | "phrase_not_in_fix"
  | "unauthenticated"
  | "not_allowed"
  | "failed";

/** The typed form's first error, in `vocab_add`'s order: the phrase rule, then the note. */
export function wordFormError(phrase: string, note: string): WordError | null {
  const err = phraseError(vocabPhrase(phrase));
  if (err) return err;
  if (noteLength(note) > VOCAB_NOTE_MAX) return "note_too_long";
  return null;
}

/** `vocab_edit`'s translation limit, checked before sending. */
export function translationError(translation: string): WordError | null {
  return noteLength(translation) > VOCAB_TRANSLATION_MAX ? "translation_too_long" : null;
}

const KNOWN = new Set<WordError>([
  "empty",
  "too_long",
  "too_many_words",
  "note_too_long",
  "translation_too_long",
  "not_found",
  "not_readable",
  "duplicate",
  "phrase_not_in_fix",
  "unauthenticated",
  "not_allowed",
]);

/** The word as the RPCs answer it (`_vocab_word_json`, 136), the fields a lesson needs. */
export type SavedWord = {
  id: string;
  phrase: string;
  translation: string | null;
  note: string | null;
  audioKey: string | null;
};

export type WordOutcome =
  | { ok: true; word: SavedWord; existing: boolean; needsTranslation: boolean; needsAudio: boolean }
  | { ok: false; error: WordError };

/**
 * What `vocab_add` / `vocab_edit` answered. The word cap is a PT429 raised by the insert trigger
 * (136, the 112 shape), so it arrives as an error, not as `{ ok: false }`. Anything unrecognised,
 * including a success without a readable word id, is "failed", never success.
 */
export function wordRpcOutcome(data: unknown, error: { code?: string } | null): WordOutcome {
  if (error) return { ok: false, error: error.code === "PT429" ? "word_cap" : "failed" };
  const d = data as Record<string, unknown> | null;
  if (d?.ok === true) {
    const w = d.word as Record<string, unknown> | null | undefined;
    const id = w?.id;
    if (typeof id !== "string" || id === "" || typeof w?.phrase !== "string") return { ok: false, error: "failed" };
    const text = (v: unknown) => (typeof v === "string" && v !== "" ? v : null);
    return {
      ok: true,
      word: { id, phrase: w.phrase, translation: text(w.translation), note: text(w.note), audioKey: text(w.audio_key) },
      existing: d.existing === true,
      needsTranslation: d.needs_translation === true,
      // 136's _vocab_result: in the word rule and no clip yet (VOC-004 voices it after the answer).
      needsAudio: d.needs_audio === true,
    };
  }
  const code = d?.error;
  return { ok: false, error: typeof code === "string" && KNOWN.has(code as WordError) ? (code as WordError) : "failed" };
}

/** `vocab_delete`'s answer: `not_found` is what an Undo asked for (already gone, another tab). */
export function deleteOutcome(data: unknown, error: { code?: string } | null): { ok: true } | { ok: false; error: WordError } {
  if (error) return { ok: false, error: "failed" };
  const d = data as Record<string, unknown> | null;
  if (d?.ok === true || d?.error === "not_found") return { ok: true };
  const code = d?.error;
  return { ok: false, error: typeof code === "string" && KNOWN.has(code as WordError) ? (code as WordError) : "failed" };
}
