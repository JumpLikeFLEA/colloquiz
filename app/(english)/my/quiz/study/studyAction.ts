"use server";

import { createClient } from "@/lib/supabase/server";

/**
 * VOC-008 (docs/decisions/0342) — one Study answer, written to `vocab_set_box` (migration 136)
 * under the learner's own session. The RPC reads `auth.uid()`, so a word that is not the caller's
 * answers `not_found`, and it owns the 0–5 check; the checks here only spare a round trip.
 *
 * Callable by anyone, like every Server Action: both arguments are untrusted. Returns whether the
 * box was saved; the player never waits on it and says so when it was not.
 */
export async function saveStudyBox(id: unknown, box: unknown): Promise<boolean> {
  if (typeof id !== "string" || typeof box !== "number" || !Number.isInteger(box) || box < 0 || box > 5) return false;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("vocab_set_box", { p_word: id, p_box: box });
  if (error) {
    console.error("/my/quiz/study: saving a box failed", error.message);
    return false;
  }
  const ok = typeof data === "object" && data !== null && (data as { ok?: unknown }).ok === true;
  if (!ok) console.error("/my/quiz/study: vocab_set_box answered", JSON.stringify(data));
  return ok;
}
