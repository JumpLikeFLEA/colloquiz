import { after, NextResponse, type NextRequest } from "next/server";
import { parseSurfaceLang, SURFACE_LANG_COOKIE } from "@/lib/alliengll/surfaceLang";
import { authUserFrom } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { shouldReclaim } from "@/lib/voice/analysis/staging";
import { parseWritingAnalysisMode } from "@/lib/writing/analysis/mode";
import { withHeadline } from "@/lib/writing/analysis/headlineText";
import { runCheckInBackground } from "@/lib/writing/analysis/server";
import { CHECK_VIEW_COLUMNS, toCheckView } from "@/lib/writing/analysis/view";

/**
 * GET /api/writing/checks/<id> — where one AI check stands (WRITE-008, docs/decisions/0313). The
 * card polls it. Read under the caller's own session: migration 129's policy lets only the owner
 * read the row, and only the granted columns, so another learner's id answers 404.
 *
 * It is also how a stalled run is picked up again, as for voice: a row still in progress that has
 * not moved for 30 s is offered to the pipeline. writing_check_claim is atomic and refuses while a
 * lease is live, so a poll that arrives while a run works changes nothing.
 *
 * The headline is worded in the reader's saved EN/RU choice, as the lesson page words it
 * (docs/decisions/0364): the card that polls sits on a lesson page in that language.
 */

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const headers = { "Cache-Control": "no-store" };
  const supabase = await createClient();
  const user = await authUserFrom(supabase);
  if (!user) return NextResponse.json({ ok: false, error: "unauthenticated" }, { status: 401, headers });

  const { data, error } = await supabase.from("writing_checks").select(CHECK_VIEW_COLUMNS).eq("id", id).maybeSingle();
  if (error) {
    if (error.code === "22P02") return NextResponse.json({ ok: false, error: "not_found" }, { status: 404, headers });
    console.error("writing check status read:", error.code, error.message);
    return NextResponse.json({ ok: false, error: "internal" }, { status: 500, headers });
  }
  const view = toCheckView(data);
  if (!view) return NextResponse.json({ ok: false, error: "not_found" }, { status: 404, headers });
  const check = withHeadline(view, parseSurfaceLang(req.cookies.get(SURFACE_LANG_COOKIE)?.value));

  const updatedAt = (data as { updated_at?: string } | null)?.updated_at ?? "";
  if (
    parseWritingAnalysisMode(process.env.WRITING_ANALYSIS_MODE) === "on" &&
    shouldReclaim(check.status, updatedAt, Date.now())
  ) {
    after(() => runCheckInBackground(id));
  }
  return NextResponse.json({ ok: true, check }, { headers });
}
