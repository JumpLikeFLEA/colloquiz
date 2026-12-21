"use server";

import { refresh } from "next/cache";
import { noteRpcOutcome, type NoteError } from "@/lib/notebook/noteForm";
import { createClient } from "@/lib/supabase/server";

/**
 * PROG-016 (docs/decisions/0241) — the notebook's deletes of a fix or a summary, each one
 * migration-112 RPC under the learner's own session: the RPC reads `auth.uid()`, so an id that is
 * not the caller's answers `not_found` and nothing here decides ownership. Own notes can no longer
 * be added or edited (VOC-006, migration 142): Vocabulary's writes are in vocabActions.ts.
 *
 * Callable by anyone, like every Server Action: every argument is untrusted and is passed through
 * as a string, never interpreted.
 */
export type NoteActionState = { error: NoteError | null; done: number };

const str = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v : "";
};

export async function deleteNotebookItem(prev: NoteActionState, form: FormData): Promise<NoteActionState> {
  const id = str(form, "id");
  const summary = str(form, "kind") === "summary";
  const supabase = await createClient();
  const { data, error } = summary
    ? await supabase.rpc("notebook_delete_summary", { p_submission_id: id })
    : await supabase.rpc("notebook_delete_entry", { p_id: id });
  const outcome = noteRpcOutcome(data, error);
  // Already gone (another tab) is what the learner asked for: refresh and show it gone.
  if (!outcome.ok && outcome.error !== "not_found") {
    if (outcome.error === "failed") console.error("/my/notebook: deleting failed", error?.message ?? data);
    return { error: outcome.error, done: prev.done };
  }
  refresh();
  return { error: null, done: prev.done + 1 };
}
