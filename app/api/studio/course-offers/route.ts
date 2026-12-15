import { NextResponse, type NextRequest } from "next/server";
import { isUuid } from "@/lib/ids";
import { OFFER_ERROR_MESSAGES, parseOfferRequest } from "@/lib/payments/sales";
import { saveCourseOffers, serviceClientForAdmin } from "@/lib/payments/salesServer";

/**
 * POST /api/studio/course-offers — the Sales page's price editor (PAY-007, docs/decisions/0319).
 *   { courseId, lavaOfferId, EUR, USD }  sets the course's prices ("" = not sold in it)
 *   { courseId, stop: true }             takes it off sale
 * -> { ok, changed } or { error }.
 *
 * Admin only, decided before the body is read: serviceClientForAdmin() returns the service-role
 * client only for a session whose profile says admin, and 403 otherwise (401 signed out).
 */
export async function POST(request: NextRequest) {
  const admin = await serviceClientForAdmin();
  if (!admin) return NextResponse.json({ error: OFFER_ERROR_MESSAGES.forbidden }, { status: 403 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: OFFER_ERROR_MESSAGES.invalid_request }, { status: 400 });
  }
  const parsed = parseOfferRequest(body);
  if (!parsed.ok) return NextResponse.json({ error: OFFER_ERROR_MESSAGES[parsed.error] }, { status: 400 });
  if (!isUuid(parsed.courseId)) return NextResponse.json({ error: OFFER_ERROR_MESSAGES.invalid_request }, { status: 400 });

  const r = await saveCourseOffers(admin, parsed.courseId, parsed.request);
  if (!r.ok) {
    if (r.error === "failed") console.error("course offers: save failed");
    const status = r.error === "not_found" ? 404 : r.error === "cohort_course" ? 400 : 500;
    return NextResponse.json({ error: OFFER_ERROR_MESSAGES[r.error] }, { status });
  }
  return NextResponse.json({ ok: true, changed: r.changed });
}
