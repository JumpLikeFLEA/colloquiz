import { NextResponse, type NextRequest } from "next/server";
import { authUserFrom } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { relayRpc } from "@/lib/studio/rpcRelay";
import { UUID_RE } from "@/lib/ids";
import { courseTopicErrorMessage } from "@/lib/topics/courseTopics";

/**
 * AUTH-028 (docs/decisions/0274) — { courseId, codes } -> { ok }.
 * set_course_topics (116) checks can_edit_course and an active seat itself and answers
 * `forbidden` otherwise. This route validates the shape and relays the code as a
 * message; it is not the gate.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const user = await authUserFrom(supabase);
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  let body: { courseId?: unknown; codes?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (
    typeof body.courseId !== "string" ||
    !UUID_RE.test(body.courseId) ||
    !Array.isArray(body.codes) ||
    !body.codes.every((c) => typeof c === "string")
  ) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const out = await relayRpc(
    supabase.rpc("set_course_topics", { p_course_id: body.courseId, p_codes: body.codes as string[] }),
    courseTopicErrorMessage,
  );
  if (out.failure) return NextResponse.json({ error: out.failure.error }, { status: out.failure.status });
  return NextResponse.json({ ok: true });
}
