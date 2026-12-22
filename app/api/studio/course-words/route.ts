import { NextResponse, type NextRequest } from "next/server";
import { authUserFrom } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { relayRpc, refusalStatus } from "@/lib/studio/rpcRelay";
import { UUID_RE } from "@/lib/ids";
import { vocabPhrase } from "@/lib/vocabulary/phrase";
import { parseWordsFilter, wordsErrorMessage } from "@/lib/courseWords/studioWords";
import { fetchWordsPage } from "@/lib/courseWords/studioWordsServer";

/**
 * AUTH-031 (docs/decisions/0337) — a course's word list in Studio.
 *   GET    ?courseId&q&filter&page          -> one page of 50 (studio_course_words_page)
 *   POST   { courseId, phrase, translation?, note?, meaning?, example? }   -> { word, restored }
 *   PATCH  { courseId, wordId, translation, note, meaning?, example? }    -> { word }
 * meaning and example (VOC-013, migration 143): on PATCH an absent one keeps the stored value and
 * '' clears it.
 *   DELETE ?courseId&wordId                               -> { ok }
 * The RPCs (139) check can_edit_course, and every write _studio_can_write; this route
 * validates the shape and relays the code as a message. It is not the gate.
 */

const str = (v: unknown, max: number) => (v === undefined || v === null ? "" : typeof v === "string" && v.length <= max ? v : null);
/** undefined when absent (keep), the string when sent, null when it is not a string within max. */
const optional = (v: unknown, max: number) => (v === undefined || v === null ? undefined : typeof v === "string" && v.length <= max ? v : null);

async function signedIn() {
  const supabase = await createClient();
  const user = await authUserFrom(supabase);
  return { supabase, user };
}

const notSignedIn = () => NextResponse.json({ error: "Not signed in." }, { status: 401 });
const invalid = () => NextResponse.json({ error: "Invalid request." }, { status: 400 });

async function readBody(request: NextRequest): Promise<Record<string, unknown> | null> {
  try {
    const b = await request.json();
    return typeof b === "object" && b !== null && !Array.isArray(b) ? b : null;
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  const { user } = await signedIn();
  if (!user) return notSignedIn();
  const p = request.nextUrl.searchParams;
  const courseId = p.get("courseId") ?? "";
  const q = p.get("q") ?? "";
  const page = Number(p.get("page") ?? "1");
  if (!UUID_RE.test(courseId) || q.length > 100 || !Number.isInteger(page) || page < 1) return invalid();

  const out = await fetchWordsPage({ courseId, query: q, filter: parseWordsFilter(p.get("filter")), page });
  if (!out) return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
  if (!out.ok) return NextResponse.json({ error: wordsErrorMessage(out.error) }, { status: refusalStatus(out.error) });
  return NextResponse.json(out);
}

export async function POST(request: NextRequest) {
  const { supabase, user } = await signedIn();
  if (!user) return notSignedIn();
  const b = await readBody(request);
  const phrase = str(b?.phrase, 200);
  const translation = str(b?.translation, 400);
  const note = str(b?.note, 2000);
  const meaning = str(b?.meaning, 400);
  const example = str(b?.example, 800);
  if (
    !b ||
    typeof b.courseId !== "string" ||
    !UUID_RE.test(b.courseId) ||
    !phrase ||
    translation === null ||
    note === null ||
    meaning === null ||
    example === null
  ) {
    return invalid();
  }
  const out = await relayRpc(
    supabase.rpc("studio_course_word_add", {
      p_course_id: b.courseId,
      p_phrase: vocabPhrase(phrase),
      p_translation: translation,
      p_note: note,
      p_meaning: meaning,
      p_example: example,
    }),
    wordsErrorMessage,
  );
  if (out.failure) return NextResponse.json({ error: out.failure.error }, { status: out.failure.status });
  return NextResponse.json({ ok: true, word: out.result.word, restored: out.result.restored });
}

export async function PATCH(request: NextRequest) {
  const { supabase, user } = await signedIn();
  if (!user) return notSignedIn();
  const b = await readBody(request);
  const translation = str(b?.translation, 400);
  const note = str(b?.note, 2000);
  const meaning = optional(b?.meaning, 400);
  const example = optional(b?.example, 800);
  if (
    !b ||
    typeof b.courseId !== "string" ||
    !UUID_RE.test(b.courseId) ||
    typeof b.wordId !== "string" ||
    !UUID_RE.test(b.wordId) ||
    translation === null ||
    note === null ||
    meaning === null ||
    example === null
  ) {
    return invalid();
  }
  const out = await relayRpc(
    supabase.rpc("studio_course_word_update", {
      p_course_id: b.courseId,
      p_word_id: b.wordId,
      p_translation: translation,
      p_note: note,
      // The RPC reads NULL as "keep" (143); supabase-js drops undefined keys, so send null.
      p_meaning: meaning ?? null,
      p_example: example ?? null,
    }),
    wordsErrorMessage,
  );
  if (out.failure) return NextResponse.json({ error: out.failure.error }, { status: out.failure.status });
  return NextResponse.json({ ok: true, word: out.result.word });
}

export async function DELETE(request: NextRequest) {
  const { supabase, user } = await signedIn();
  if (!user) return notSignedIn();
  const p = request.nextUrl.searchParams;
  const courseId = p.get("courseId") ?? "";
  const wordId = p.get("wordId") ?? "";
  if (!UUID_RE.test(courseId) || !UUID_RE.test(wordId)) return invalid();
  const out = await relayRpc(
    supabase.rpc("studio_course_word_delete", { p_course_id: courseId, p_word_id: wordId }),
    wordsErrorMessage,
  );
  if (out.failure) return NextResponse.json({ error: out.failure.error }, { status: out.failure.status });
  return NextResponse.json({ ok: true });
}
