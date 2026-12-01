import { NextResponse, type NextRequest } from "next/server";
import { authUserFrom } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { relayRpc } from "@/lib/studio/rpcRelay";
import { coursePhraseErrorMessage, CoursePhrasesInputSchema } from "@/lib/coursePhrases/phrases";

/**
 * docs/decisions/0277 — { courseId, phrases: [{ text, label }] } -> { ok }.
 * set_course_phrases (117) checks can_edit_course and an active seat itself, trims, and
 * enforces every length and duplicate rule. This route validates the shape and relays
 * the refusal as a message; it is not the gate.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const user = await authUserFrom(supabase);
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const body = CoursePhrasesInputSchema.safeParse(raw);
  if (!body.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const out = await relayRpc(
    supabase.rpc("set_course_phrases", {
      p_course_id: body.data.courseId,
      p_phrases: body.data.phrases.map((p) => ({ text: p.text, label: p.label ?? null })),
    }),
    coursePhraseErrorMessage,
  );
  if (out.failure) return NextResponse.json({ error: out.failure.error }, { status: out.failure.status });
  return NextResponse.json({ ok: true });
}
