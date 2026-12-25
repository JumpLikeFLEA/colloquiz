import "server-only";
import { authUserFrom } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fixRows } from "@/lib/notebook/fixes";
import { parseNotebook } from "@/lib/notebook/parseNotebook";
import type { FixEntry } from "@/lib/notebook/types";
import { parseVocabularyPage, type VocabWord } from "@/lib/notebook/vocabulary";
import { greetingName } from "./greeting";

/**
 * /my's two reads of its own (docs/decisions/0362), both under the learner's own session and both
 * courtesies the page wraps in failSoft: a failure leaves the greeting without a name, or the
 * Notebook block without its preview. The service role is never used.
 */

/** The name in the greeting, from the learner's own `profiles` row. */
export async function getGreetingName(): Promise<string | null> {
  const supabase = await createClient();
  const user = await authUserFrom(supabase);
  if (!user) return null;
  const { data, error } = await supabase.from("profiles").select("full_name, display_name").eq("id", user.id).maybeSingle();
  if (error) throw new Error(error.message);
  return greetingName(data?.full_name as string | null, data?.display_name as string | null);
}

/** Words the Notebook block lists, newest first, and fixes. */
export const PREVIEW_WORDS = 4;
export const PREVIEW_FIXES = 3;

export type NotebookPreview = { words: VocabWord[]; fixes: FixEntry[] };

/**
 * The Notebook block's preview: the 4 newest Vocabulary entries (`my_vocabulary`, 136, one page of 4)
 * and the 3 newest fixes (`my_notebook`, 112, through the Fixes tab's own rule, lib/notebook/fixes).
 * Throws on a failed or unreadable answer; the page then shows the block without its tabs.
 */
export async function getNotebookPreview(): Promise<NotebookPreview | null> {
  const supabase = await createClient();
  const user = await authUserFrom(supabase);
  if (!user) return null;
  const [vocabRes, notebookRes] = await Promise.all([
    supabase.rpc("my_vocabulary", { p_limit: PREVIEW_WORDS }),
    supabase.rpc("my_notebook"),
  ]);
  if (vocabRes.error) throw new Error(vocabRes.error.message);
  if (notebookRes.error) throw new Error(notebookRes.error.message);
  const vocab = parseVocabularyPage(vocabRes.data, () => console.error("/my: a my_vocabulary row does not read"));
  if (!vocab) throw new Error("my_vocabulary returned an unexpected shape");
  const notebook = parseNotebook(notebookRes.data, () => console.error("/my: a my_notebook row does not read"));
  if (!notebook) throw new Error("my_notebook returned an unexpected shape");
  return { words: vocab.words.slice(0, PREVIEW_WORDS), fixes: fixRows(notebook.entries).slice(0, PREVIEW_FIXES) };
}
