import { recordAnonListen } from "./anonListens";
import { countsAsListened } from "./listenThreshold";

/**
 * PLAY-027 (docs/decisions/0310, 0312) — everything about a listen that is
 * not counting: watching the clip and storing the listen. Its own chunk, which
 * the audio block loads on the clip's first `play` (and the player when a
 * listen is to be stored), so a lesson's first load carries none of it. A
 * lesson with no clip never fetches it.
 */

/** The elements already watched, so a pause and a replay attach nothing new. */
const watched = new WeakSet<object>();

/** The part of `HTMLAudioElement` this reads. */
export interface WatchedAudio {
  played: { readonly length: number; start(i: number): number; end(i: number): number };
  duration: number;
  ended: boolean;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

/** Calls `onListened` once, when the clip first counts as listened
 * (`countsAsListened`, read on `timeupdate` and `ended`), then stops
 * listening. A second call for the same element does nothing. */
export function watchListen(audio: WatchedAudio, onListened: () => void): void {
  if (watched.has(audio)) return;
  watched.add(audio);
  const check = () => {
    if (!countsAsListened(audio)) return;
    audio.removeEventListener("timeupdate", check);
    audio.removeEventListener("ended", check);
    onListened();
  };
  audio.addEventListener("timeupdate", check);
  audio.addEventListener("ended", check);
}

/** Stores a listen like an attempt (ANON-013): to this browser's store for
 * everyone, then, for a signed-in learner, through the pending upload
 * (`uploadPendingListens`, which loads the Supabase client). Failures are
 * logged; what was not sent stays stored for the next mount. */
export async function saveListen(lessonVersionId: string, blockId: string, isSignedIn: boolean): Promise<void> {
  recordAnonListen(lessonVersionId, blockId);
  if (!isSignedIn) return;
  try {
    const { uploadPendingListens } = await import("./lessonListen");
    const { createClient } = await import("@/lib/supabase/client");
    await uploadPendingListens(createClient());
  } catch (err) {
    console.error("failed to upload lesson listens", err);
  }
}
