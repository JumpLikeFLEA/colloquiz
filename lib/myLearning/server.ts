import "server-only";
import { authUserFrom } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { parseNotebook } from "@/lib/notebook/parseNotebook";
import { parseVocabularyPage } from "@/lib/notebook/vocabulary";
import { greetingName } from "./greeting";
import { PREVIEW_WORDS, previewFrom, type NotebookPreview } from "./preview";

export type { NotebookPreview } from "./preview";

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

/**
 * The Notebook block's preview: the 4 newest Vocabulary entries (`my_vocabulary`, 136, one page of 4)
 * and the 3 newest fixes (`my_notebook`, 112), shaped by the pure previewFrom (./preview, tested there).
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
  return previewFrom(vocab.words, notebook.entries);
}
