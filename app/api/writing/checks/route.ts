import { after, NextResponse, type NextRequest } from "next/server";
import { authUserFrom } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { checkWritingBody } from "@/lib/writing/answer";
import { CHECK_ERROR_STATUS } from "@/lib/writing/analysis/errors";
import { parseWritingAnalysisMode } from "@/lib/writing/analysis/mode";
import { runCheckInBackground } from "@/lib/writing/analysis/server";

/**
 * POST /api/writing/checks — ask for the AI check on a writing task (WRITE-008,
 * docs/decisions/0313). Body: { lessonId, blockId, body }.
 *
 * Every rule that matters is request_writing_check's (migration 129), run under the caller's
 * session: the allowance, a published writing task, the lesson open, one check per task, the daily
 * cap. This route refuses while WRITING_ANALYSIS_MODE is off, normalises the text as a sent answer
 * is (lib/writing/answer.ts), and starts the run after the response. The body is never logged.
 */

type RequestResult = { ok: true; check_id: string } | { ok: false; error: string; check_id?: string; retry_at?: string };

function id(v: unknown): string | null {
  return typeof v === "string" && v.length > 0 && v.length <= 128 ? v : null;
}

export async function POST(request: NextRequest) {
  const headers = { "Cache-Control": "no-store" };
  if (parseWritingAnalysisMode(process.env.WRITING_ANALYSIS_MODE) !== "on") {
    return NextResponse.json({ ok: false, error: "off" }, { status: 503, headers });
  }
  const supabase = await createClient();
  const user = await authUserFrom(supabase);
  if (!user) return NextResponse.json({ ok: false, error: "unauthenticated" }, { status: 401, headers });

  let input: Record<string, unknown> = {};
  try {
    input = (await request.json()) as Record<string, unknown>;
  } catch {
    // Treated as missing fields below.
  }
  const lessonId = id(input.lessonId);
  const blockId = id(input.blockId);
  if (!lessonId || !blockId) return NextResponse.json({ ok: false, error: "invalid_request" }, { status: 400, headers });
  const checked = checkWritingBody(input.body);
  if (!checked.ok) return NextResponse.json({ ok: false, error: checked.error }, { status: 422, headers });

  const { data, error } = await supabase.rpc("request_writing_check", {
    p_lesson_id: lessonId,
    p_block_id: blockId,
    p_body: checked.body,
  });
  if (error) {
    // A malformed UUID is a cast error before the function body runs.
    if (error.code === "22P02") return NextResponse.json({ ok: false, error: "invalid_request" }, { status: 400, headers });
    console.error("request_writing_check:", error.code, error.message);
    return NextResponse.json({ ok: false, error: "internal" }, { status: 500, headers });
  }

  const result = data as RequestResult;
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.error, checkId: result.check_id ?? null, retryAt: result.retry_at ?? null },
      { status: CHECK_ERROR_STATUS[result.error] ?? 400, headers },
    );
  }
  after(() => runCheckInBackground(result.check_id));
  return NextResponse.json({ ok: true, checkId: result.check_id }, { headers });
}
