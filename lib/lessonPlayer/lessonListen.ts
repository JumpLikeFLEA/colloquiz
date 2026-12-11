import type { SupabaseClient } from "@supabase/supabase-js";
import { readAnonListens, removeAnonListens, type AnonListen, type ListensStorageBackend } from "./anonListens";

export type LessonListenResult = "skipped" | "no-session" | "recorded" | "refused";

/**
 * PROG-026 (docs/decisions/0310) — records that the signed-in learner
 * listened to an audio clip (`record_lesson_listen`, migration 126). PLAY-027's
 * player calls it when a clip counts as listened; `uploadPendingListens`
 * calls it for listens made before sign-in.
 *
 * Same contract as `recordLessonOpen` (lessonOpen.ts): the session is checked
 * first, so an expired session costs no doomed RPC; a refusal (`not_readable`,
 * `not_audio`) is returned, not thrown; a transport error is thrown for the
 * caller to log. "already" (a second listen) counts as recorded.
 */
export async function recordLessonListen(
  supabase: SupabaseClient,
  lessonVersionId: string,
  blockId: string,
): Promise<LessonListenResult> {
  if (!lessonVersionId || !blockId) return "skipped";

  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return "no-session";

  return callRecord(supabase, lessonVersionId, blockId);
}

async function callRecord(supabase: SupabaseClient, lessonVersionId: string, blockId: string): Promise<"recorded" | "refused"> {
  const { data, error } = await supabase.rpc("record_lesson_listen", {
    p_lesson_version_id: lessonVersionId,
    p_block_id: blockId,
  });
  if (error) throw new Error(error.message);
  return (data as { ok?: boolean } | null)?.ok ? "recorded" : "refused";
}

export type ListenUploadResult = { status: "empty" | "no-session" | "uploaded"; uploaded: number };

/**
 * The default path of 0048 Decision 1 for listens: once a session exists in
 * this browser, send every stored listen and remove the ones the server
 * answered. A refused listen is removed too: retrying it cannot succeed (an
 * anonymous visitor could only have heard a clip it could read). A transport
 * error stops the upload and leaves the rest stored for the next try; the RPC
 * is idempotent, so a repeat is harmless.
 */
export async function uploadPendingListens(
  supabase: SupabaseClient,
  backend?: ListensStorageBackend | null,
): Promise<ListenUploadResult> {
  // undefined falls back to the browser's localStorage (the default parameter).
  const listens = readAnonListens(backend);
  if (listens.length === 0) return { status: "empty", uploaded: 0 };

  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { status: "no-session", uploaded: 0 };

  const done: AnonListen[] = [];
  let recorded = 0;
  try {
    for (const l of listens) {
      if ((await callRecord(supabase, l.lessonVersionId, l.blockId)) === "recorded") recorded++;
      done.push(l);
    }
  } finally {
    removeAnonListens(done, backend);
  }
  return { status: "uploaded", uploaded: recorded };
}
