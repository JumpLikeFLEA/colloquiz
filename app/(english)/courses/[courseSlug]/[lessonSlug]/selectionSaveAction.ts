"use server";

import { createClient } from "@/lib/supabase/server";
import { phraseError, VOCAB_CONTEXT_MAX, vocabContext, vocabPhrase } from "@/lib/vocabulary/phrase";
import { phraseInSentence } from "@/lib/vocabulary/sentence";
import { deleteOutcome, translationError, wordRpcOutcome, type WordError, type WordOutcome } from "@/lib/vocabulary/wordForm";
import { removeClipLater, voiceLater } from "../../../vocabSpeechAfter";

/**
 * VOC-005 (docs/decisions/0338) — the Save chip's writes, each a migration-136 RPC under the
 * learner's own session: `vocab_add` with the lesson sentence, `vocab_delete` for Undo, and
 * `vocab_edit` for the inline note and a typed translation. `translateSavedWord` is the chip's
 * second call after a save that came back without a translation: VOC-003's request path.
 *
 * Like addLessonNote (PROG-022), nothing redirects or refreshes: re-rendering the lesson page would
 * hand the player a new attemptId, and the learner's answers must stay as they are.
 *
 * Callable by anyone, like every Server Action: every argument is untrusted and passed through as
 * a string; the RPCs read auth.uid(), check the lesson is readable and own the limits. An anonymous
 * caller (an expired session) is answered `unauthenticated` here, since `anon` has no EXECUTE on
 * the RPCs (136) and its permission error would otherwise read "failed".
 */
export type SelectionSaveResult = WordOutcome;
export type SelectionUndoResult = { ok: true } | { ok: false; error: WordError };
export type TranslateResult = { ok: true; translation: string | null } | { ok: false; error: WordError };

const asString = (v: unknown) => (typeof v === "string" ? v : "");

async function signedIn() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ? supabase : null;
}

export async function saveSelectedPhrase(phrase: unknown, sentence: unknown, lessonId: unknown): Promise<SelectionSaveResult> {
  const p = vocabPhrase(asString(phrase));
  const early = phraseError(p);
  if (early) return { ok: false, error: early };

  const supabase = await signedIn();
  if (!supabase) return { ok: false, error: "unauthenticated" };

  // A sentence the phrase is not in (a selection running across two blocks) would be refused with
  // phrase_not_in_context: the phrase is saved without one instead (0338).
  const s = vocabContext(asString(sentence));
  const context = s !== "" && [...s].length <= VOCAB_CONTEXT_MAX && phraseInSentence(p, s) ? s : null;

  const { data, error } = await supabase.rpc("vocab_add", {
    p_phrase: p,
    p_context: context,
    p_course: null,
    p_lesson: asString(lessonId) || null,
    p_note: null,
  });
  const outcome = wordRpcOutcome(data, error);
  if (!outcome.ok && outcome.error === "failed") console.error("lesson: saving a selected phrase failed", error?.message ?? data);
  if (outcome.ok && outcome.needsAudio) voiceLater(outcome.word.id, "lesson");
  return outcome;
}

/**
 * VOC-004 (0350 Decision 7): the chip's look for the clip after a save, a read only under the
 * learner's session (RLS: their own words); it never generates. The chip asks at about 2, 4 and
 * 8 s and stops as soon as a key arrives.
 */
export async function savedWordAudio(id: unknown): Promise<{ audioKey: string | null }> {
  const supabase = await signedIn();
  if (!supabase) return { audioKey: null };
  const { data, error } = await supabase.from("vocab_words").select("audio_key").eq("id", asString(id)).maybeSingle();
  if (error) console.error("lesson: reading a saved word's clip failed", error.message);
  return { audioKey: typeof data?.audio_key === "string" ? data.audio_key : null };
}

/**
 * The word's translation, asking the provider when it has none (VOC-003's `translateWord`: the
 * switch, the daily cap and a failure all leave it pending, and the nightly sweep fills it later).
 * The word is read under the learner's session first: RLS shows only their own, so a word id from
 * someone else is `not_found` before the service-role path is reached.
 */
export async function translateSavedWord(id: unknown): Promise<TranslateResult> {
  const wordId = asString(id);
  const supabase = await signedIn();
  if (!supabase) return { ok: false, error: "unauthenticated" };

  const read = async () => supabase.from("vocab_words").select("translation").eq("id", wordId).maybeSingle();
  const first = await read();
  if (first.error) {
    console.error("lesson: reading a saved word failed", first.error.message);
    return { ok: false, error: "failed" };
  }
  if (!first.data) return { ok: false, error: "not_found" };
  if (first.data.translation) return { ok: true, translation: first.data.translation };

  try {
    // Loaded on this path only: the provider code and the service role stay out of the module the
    // chip's client reference points at (and out of jsdom component tests, which cannot resolve
    // `server-only`).
    const { translateVocabWord } = await import("@/lib/vocabulary/translate/server");
    await translateVocabWord(wordId);
  } catch (e) {
    console.error("lesson: translating a saved word failed", (e as Error).message);
  }
  const again = await read();
  return { ok: true, translation: again.data?.translation ?? null };
}

/** Undo: the word the chip just saved. Already gone (another tab) is what the learner asked for. */
export async function undoSelectedPhrase(id: unknown): Promise<SelectionUndoResult> {
  const supabase = await signedIn();
  if (!supabase) return { ok: false, error: "unauthenticated" };
  // A private clip goes with its word (0332 4.4): its key is read before the row is gone.
  const clip = await supabase.from("vocab_words").select("audio_key").eq("id", asString(id)).maybeSingle();
  const { data, error } = await supabase.rpc("vocab_delete", { p_word: asString(id) });
  const outcome = deleteOutcome(data, error);
  if (!outcome.ok && outcome.error === "failed") console.error("lesson: undoing a selected phrase failed", error?.message ?? data);
  if (outcome.ok) removeClipLater(typeof clip.data?.audio_key === "string" ? clip.data.audio_key : null, "lesson");
  return outcome;
}

/**
 * The chip's inline note, and a translation the learner types while one is pending. `vocab_edit`
 * replaces the phrase and the note, so both are sent as the chip holds them; a NULL translation
 * keeps the stored one (136).
 */
export async function editSavedWord(id: unknown, phrase: unknown, note: unknown, translation: unknown): Promise<SelectionSaveResult> {
  const t = typeof translation === "string" ? translation : null;
  if (t !== null) {
    const early = translationError(t);
    if (early) return { ok: false, error: early };
  }
  const supabase = await signedIn();
  if (!supabase) return { ok: false, error: "unauthenticated" };
  const { data, error } = await supabase.rpc("vocab_edit", {
    p_word: asString(id),
    p_phrase: asString(phrase),
    p_translation: t,
    p_note: asString(note),
  });
  const outcome = wordRpcOutcome(data, error);
  if (!outcome.ok && outcome.error === "failed") console.error("lesson: editing a saved word failed", error?.message ?? data);
  return outcome;
}
