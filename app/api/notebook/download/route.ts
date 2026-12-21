import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { authUserFrom } from "@/lib/auth";
import { parseSurfaceLang, SURFACE_LANG_COOKIE } from "@/lib/alliengll/surfaceLang";
import { parseNotebook } from "@/lib/notebook/parseNotebook";
import { notebookFileName, notebookTextFile } from "@/lib/notebook/textFile";
import { parseVocabularyPage } from "@/lib/notebook/vocabulary";
import { createClient } from "@/lib/supabase/server";

/**
 * GET /api/notebook/download — the caller's notebook as one text file (PROG-019,
 * docs/decisions/0236 section 8, 0243). Built on the server from `my_notebook()` (112), read under
 * the caller's own session, so RLS returns their own rows only; takes no input, so the JWT is the
 * only selector (the account export's rule). Headings follow the saved EN/RU choice. No AI call.
 *
 * VOC-006 (docs/decisions/0340): Vocabulary comes from one `my_vocabulary(p_limit => 1000)` call.
 * The cap and the read's clamp are both 1,000, so a reply with a next page means words would be
 * missing: the download fails rather than shortens (0250, as the account export does, 0334 item 8).
 */
const NO_STORE = { "Cache-Control": "no-store" };

export async function GET() {
  const supabase = await createClient();
  const user = await authUserFrom(supabase);
  if (!user) return NextResponse.json({ ok: false, error: "unauthenticated" }, { status: 401, headers: NO_STORE });

  const [notebookRes, vocabRes] = await Promise.all([supabase.rpc("my_notebook"), supabase.rpc("my_vocabulary", { p_limit: 1000 })]);
  if (notebookRes.error || vocabRes.error) {
    console.error("notebook download read:", notebookRes.error ?? vocabRes.error);
    return NextResponse.json({ ok: false, error: "internal" }, { status: 500, headers: NO_STORE });
  }
  const notebook = parseNotebook(notebookRes.data, () => console.error("notebook download: a my_notebook row does not read"));
  const vocabulary = parseVocabularyPage(vocabRes.data, () => console.error("notebook download: a my_vocabulary row does not read"));
  if (!notebook || !vocabulary || vocabulary.next !== null) {
    if (vocabulary?.next) console.error("notebook download: my_vocabulary returned more than one page");
    return NextResponse.json({ ok: false, error: "internal" }, { status: 500, headers: NO_STORE });
  }

  const lang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);
  const now = new Date();
  const body = notebookTextFile({ entries: notebook.entries, summaries: notebook.summaries, words: vocabulary.words, lang, now });
  return new NextResponse(new TextEncoder().encode(body), {
    headers: {
      ...NO_STORE,
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="${notebookFileName(now)}"`,
    },
  });
}
