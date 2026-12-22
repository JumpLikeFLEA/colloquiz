"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { noteLength } from "@/lib/notebook/noteForm";
import { phraseError, VOCAB_NOTE_MAX, vocabPhrase } from "@/lib/vocabulary/phrase";
import { deleteOutcome, translationError, wordRpcOutcome, type WordError } from "@/lib/vocabulary/wordForm";
import { removeClipLater, voiceLater } from "../../vocabSpeechAfter";

/**
 * VOC-006 (docs/decisions/0340) — the notebook's Vocabulary writes, each a migration-136 RPC under
 * the learner's own session: `vocab_edit` (Edit, Shorten it, a typed translation), `vocab_delete`,
 * and `vocab_add_from_fix` ("+" and highlighting on a fix). The RPCs read `auth.uid()`, so a word
 * or a fix that is not the caller's answers `not_found`; they own the rule and the limits, and the
 * checks here only spare a round trip.
 *
 * A word that comes back without a translation is sent to VOC-003's request path after the answer
 * (`after`), as the lesson's typed form does (0338), so nothing waits on the provider. An imported
 * word is sent only here, once the learner edits it (0332 4.2, policy 1.19); the sweep never
 * picks one (138).
 *
 * Callable by anyone, like every Server Action: every argument is untrusted and passed as a string.
 * An anonymous caller is answered `unauthenticated` here, since `anon` has no EXECUTE on the RPCs.
 */
export type WordActionState = { error: WordError | null; done: number };
export type FixWordResult = { ok: true; existing: boolean } | { ok: false; error: WordError };

const str = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v : "";
};

async function signedIn() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ? supabase : null;
}

/** The word's clip key, read under the learner's session (RLS: their own words only). */
async function audioKeyOf(supabase: NonNullable<Awaited<ReturnType<typeof signedIn>>>, id: string): Promise<string | null> {
  const { data } = await supabase.from("vocab_words").select("audio_key").eq("id", id).maybeSingle();
  return typeof data?.audio_key === "string" ? data.audio_key : null;
}

function translateLater(id: string) {
  after(async () => {
    try {
      const { translateVocabWord } = await import("@/lib/vocabulary/translate/server");
      await translateVocabWord(id);
    } catch (e) {
      console.error("/my/notebook: translating a word failed", (e as Error).message);
    }
  });
}

/**
 * Edit, Shorten it and a typed translation. `vocab_edit` replaces the phrase and the note, so the
 * form always sends both. The phrase is normalised and checked only when it changed: an imported
 * long note may be saved with its phrase as it is, so its note can be edited (136). A missing
 * `translation` field keeps the stored one; an empty one clears it.
 */
export async function editWord(prev: WordActionState, form: FormData): Promise<WordActionState> {
  const original = str(form, "original");
  const typed = str(form, "phrase");
  const phrase = typed === original ? original : vocabPhrase(typed);
  const note = str(form, "note");
  const translation = form.has("translation") ? str(form, "translation") : null;
  const early =
    (phrase !== original ? phraseError(phrase) : null) ??
    (noteLength(note) > VOCAB_NOTE_MAX ? "note_too_long" : null) ??
    (translation !== null ? translationError(translation) : null);
  if (early) return { error: early, done: prev.done };

  const supabase = await signedIn();
  if (!supabase) return { error: "unauthenticated", done: prev.done };
  // A changed phrase clears the clip (136); a private one goes with it (0332 4.4), so its key is
  // read first. An unchanged phrase keeps its clip and needs no read.
  const before = phrase !== original ? await audioKeyOf(supabase, str(form, "id")) : null;
  const { data, error } = await supabase.rpc("vocab_edit", {
    p_word: str(form, "id"),
    p_phrase: phrase,
    p_translation: translation,
    p_note: note,
  });
  const outcome = wordRpcOutcome(data, error);
  if (!outcome.ok) {
    if (outcome.error === "failed") console.error("/my/notebook: editing a word failed", error?.message ?? data);
    return { error: outcome.error, done: prev.done };
  }
  if (outcome.needsTranslation) translateLater(outcome.word.id);
  if (before !== outcome.word.audioKey) removeClipLater(before, "/my/notebook");
  if (outcome.needsAudio) voiceLater(outcome.word.id, "/my/notebook");
  refresh();
  return { error: null, done: prev.done + 1 };
}

export async function deleteWord(prev: WordActionState, form: FormData): Promise<WordActionState> {
  const supabase = await signedIn();
  if (!supabase) return { error: "unauthenticated", done: prev.done };
  const clip = await audioKeyOf(supabase, str(form, "id"));
  const { data, error } = await supabase.rpc("vocab_delete", { p_word: str(form, "id") });
  // Already gone (another tab) is what the learner asked for: refresh and show it gone.
  const outcome = deleteOutcome(data, error);
  if (!outcome.ok) {
    if (outcome.error === "failed") console.error("/my/notebook: deleting a word failed", error?.message ?? data);
    return { error: outcome.error, done: prev.done };
  }
  removeClipLater(clip, "/my/notebook");
  refresh();
  return { error: null, done: prev.done + 1 };
}

/** "+" on a fix (its whole Better line) or a highlighted part of a longer one (0332 section 2). */
export async function addFixWord(entryId: unknown, phrase: unknown): Promise<FixWordResult> {
  const p = vocabPhrase(typeof phrase === "string" ? phrase : "");
  const early = phraseError(p);
  if (early) return { ok: false, error: early };
  const supabase = await signedIn();
  if (!supabase) return { ok: false, error: "unauthenticated" };
  const { data, error } = await supabase.rpc("vocab_add_from_fix", {
    p_entry: typeof entryId === "string" ? entryId : "",
    p_phrase: p,
  });
  const outcome = wordRpcOutcome(data, error);
  if (!outcome.ok) {
    if (outcome.error === "failed") console.error("/my/notebook: adding a word from a fix failed", error?.message ?? data);
    return outcome;
  }
  if (outcome.needsTranslation) translateLater(outcome.word.id);
  if (outcome.needsAudio) voiceLater(outcome.word.id, "/my/notebook");
  refresh();
  return { ok: true, existing: outcome.existing };
}
