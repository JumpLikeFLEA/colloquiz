import { NextResponse, type NextRequest } from "next/server";
import { authUserFrom } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { relayRpc } from "@/lib/studio/rpcRelay";
import { UUID_RE } from "@/lib/ids";
import { wordsErrorMessage } from "@/lib/courseWords/studioWords";
import { WORDS_IMPORT_MAX_ROWS } from "@/lib/courseWords/wordsTable";

/**
 * AUTH-031 (docs/decisions/0337) — { courseId, words: [{ phrase, translation, note, meaning, example }], dryRun }
 * -> studio_course_words_import's counts and refused rows. The browser parses the file
 * (lib/courseWords/wordsTable.ts) and sends the same rows twice: once as a preview (dryRun),
 * then once to write. The RPC (139) checks the editor and an active seat and decides every
 * refusal; this route only bounds the request.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const user = await authUserFrom(supabase);
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  let body: { courseId?: unknown; words?: unknown; dryRun?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (
    typeof body.courseId !== "string" ||
    !UUID_RE.test(body.courseId) ||
    typeof body.dryRun !== "boolean" ||
    !Array.isArray(body.words) ||
    body.words.length === 0
  ) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (body.words.length > WORDS_IMPORT_MAX_ROWS) {
    return NextResponse.json({ error: "The file has more than 10,000 rows. Split it and import each part." }, { status: 400 });
  }

  const out = await relayRpc(
    supabase.rpc("studio_course_words_import", {
      p_course_id: body.courseId,
      p_words: body.words,
      p_dry_run: body.dryRun,
    }),
    wordsErrorMessage,
  );
  if (out.failure) return NextResponse.json({ error: out.failure.error }, { status: out.failure.status });
  return NextResponse.json(out.result);
}
