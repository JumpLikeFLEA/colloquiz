import { NextResponse, type NextRequest } from "next/server";
import { authUserFrom } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { OFFER_ERROR_MESSAGES, parseOfferRequest } from "@/lib/payments/sales";
import { saveCourseOffers } from "@/lib/payments/salesServer";
import { createClient } from "@/lib/supabase/server";

/**
 * POST /api/studio/course-offers — the Sales page's price editor (PAY-007 0319, PAY-010 0329).
 *   { courseId, lavaOfferId, EUR, USD }  sets the course's prices ("" = not sold in it)
 *   { courseId, stop: true }             takes it off sale
 * -> { ok, changed } or { error }.
 *
 * Admin only: the save is admin_set_course_offers (134), called with the caller's own session;
 * it refuses a non-admin (403 here). A signed-out caller is refused before the body is read.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  if (!(await authUserFrom(supabase))) {
    return NextResponse.json({ error: OFFER_ERROR_MESSAGES.forbidden }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: OFFER_ERROR_MESSAGES.invalid_request }, { status: 400 });
  }
  const parsed = parseOfferRequest(body);
  if (!parsed.ok) return NextResponse.json({ error: OFFER_ERROR_MESSAGES[parsed.error] }, { status: 400 });
  if (!isUuid(parsed.courseId)) return NextResponse.json({ error: OFFER_ERROR_MESSAGES.invalid_request }, { status: 400 });

  const r = await saveCourseOffers(supabase, parsed.courseId, parsed.request);
  if (!r.ok) {
    if (r.error === "failed") console.error("course offers: save failed");
    const status =
      r.error === "forbidden" ? 403 : r.error === "not_found" ? 404 : r.error === "failed" ? 500 : 400;
    return NextResponse.json({ error: OFFER_ERROR_MESSAGES[r.error] }, { status });
  }
  return NextResponse.json({ ok: true, changed: r.changed });
}
