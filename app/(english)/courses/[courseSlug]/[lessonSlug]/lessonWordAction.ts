"use server";

import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { vocabPhrase } from "@/lib/vocabulary/phrase";
import { wordFormError, wordRpcOutcome, type WordError } from "@/lib/vocabulary/wordForm";
import { voiceLater } from "../../../vocabSpeechAfter";

/**
 * VOC-005 (docs/decisions/0338) — the lesson's "Add a phrase" dialog (PROG-022, 0248) saves a typed
 * phrase to Vocabulary: one `vocab_add` (migration 136) under the learner's own session, with the
 * lesson and no sentence, so the word is `typed` and its translation stays private (0332 4.4). The
 * RPC decides whether the lesson is readable and enforces the rule, the note limit and the cap; the
 * form checks the same limits first (lib/vocabulary/wordForm), only to spare a round trip.
 *
 * A word saved without a translation is sent to VOC-003's request path after the answer (`after`),
 * so the dialog never waits on the provider; the chip is where the translation is shown on tap.
 *
 * Nothing redirects or refreshes: re-rendering the lesson page would hand the player a new
 * attemptId (0086, 0153), and the learner's answers must stay as they are.
 *
 * Callable by anyone, like every Server Action: every argument is untrusted and passed as a string.
 * An anonymous caller (an expired session) is answered `unauthenticated` here, since `anon` has no
 * EXECUTE on the RPC and its permission error would otherwise read "failed".
 */
/** `existing`: the phrase was already in Vocabulary, so nothing changed (the dialog says so). */
export type WordActionState = { error: WordError | null; done: number; existing?: boolean };

const str = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v : "";
};

export async function addLessonWord(prev: WordActionState, form: FormData): Promise<WordActionState> {
  const phrase = vocabPhrase(str(form, "phrase"));
  const note = str(form, "note");
  const lessonId = str(form, "lessonId");
  const early = wordFormError(phrase, note);
  if (early) return { error: early, done: prev.done };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "unauthenticated", done: prev.done };

  const { data, error } = await supabase.rpc("vocab_add", {
    p_phrase: phrase,
    p_context: null,
    p_course: null,
    p_lesson: lessonId || null,
    p_note: note,
  });
  const outcome = wordRpcOutcome(data, error);
  if (!outcome.ok) {
    if (outcome.error === "failed") console.error("lesson: adding a Vocabulary word failed", error?.message ?? data);
    return { error: outcome.error, done: prev.done };
  }
  if (outcome.needsAudio) voiceLater(outcome.word.id, "lesson");
  if (outcome.needsTranslation) {
    const id = outcome.word.id;
    after(async () => {
      try {
        const { translateVocabWord } = await import("@/lib/vocabulary/translate/server");
        await translateVocabWord(id);
      } catch (e) {
        console.error("lesson: translating a typed word failed", (e as Error).message);
      }
    });
  }
  return { error: null, done: prev.done + 1, existing: outcome.existing };
}
