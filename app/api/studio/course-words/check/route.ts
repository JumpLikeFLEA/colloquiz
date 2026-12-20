import { NextResponse, type NextRequest } from "next/server";
import { authUserFrom } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { relayRpc } from "@/lib/studio/rpcRelay";
import { UUID_RE } from "@/lib/ids";
import { MARK_CHECKED_MAX, wordsErrorMessage } from "@/lib/courseWords/studioWords";

/**
 * AUTH-031 follow-up (docs/decisions/0337, "Mark this page checked") — { courseId, wordIds }
 * -> { marked }. studio_course_words_mark_checked (140) checks the editor and an active seat,
 * and skips words already checked, without a translation, deleted or of another course; this
 * route only bounds the request.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const user = await authUserFrom(supabase);
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  let body: { courseId?: unknown; wordIds?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const ids = body.wordIds;
  if (
    typeof body.courseId !== "string" ||
    !UUID_RE.test(body.courseId) ||
    !Array.isArray(ids) ||
    ids.length === 0 ||
    ids.length > MARK_CHECKED_MAX ||
    !ids.every((id) => typeof id === "string" && UUID_RE.test(id))
  ) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const out = await relayRpc(
    supabase.rpc("studio_course_words_mark_checked", { p_course_id: body.courseId, p_word_ids: ids as string[] }),
    wordsErrorMessage,
  );
  if (out.failure) return NextResponse.json({ error: out.failure.error }, { status: out.failure.status });
  return NextResponse.json({ ok: true, marked: out.result.marked });
}
