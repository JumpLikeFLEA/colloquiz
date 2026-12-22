import { after } from "next/server";
import { isPrivateClipPath } from "@/lib/vocabulary/speech/clipPath";

/**
 * VOC-004 (docs/decisions/0350) — the Vocabulary actions' hand-off to the speech pipeline, after
 * the learner's answer (`after`), so nothing in the request waits on Google or on Storage.
 *
 * `lib/vocabulary/speech/server` is imported inside the callback, not at the top: it keeps
 * `server-only`, the service role and the key out of the modules the client references name, and
 * out of the jsdom component tests (the 0338 precedent for translate/server).
 */
export function voiceLater(wordId: string, where: string) {
  after(async () => {
    try {
      const { voiceVocabWord } = await import("@/lib/vocabulary/speech/server");
      await voiceVocabWord(wordId);
    } catch (e) {
      console.error(`${where}: voicing a word failed`, (e as Error).message);
    }
  });
}

/**
 * A private clip goes with its word (0332 4.4): the caller read the word's audio_key under the
 * learner's own session before deleting or re-phrasing it. A shared path is never removed; a
 * removal that fails is left to the nightly orphan sweep.
 */
export function removeClipLater(audioKey: string | null | undefined, where: string) {
  if (!isPrivateClipPath(audioKey)) return;
  after(async () => {
    try {
      const { removeVocabClips } = await import("@/lib/vocabulary/speech/server");
      await removeVocabClips([audioKey]);
    } catch (e) {
      console.error(`${where}: removing a clip failed`, (e as Error).message);
    }
  });
}
