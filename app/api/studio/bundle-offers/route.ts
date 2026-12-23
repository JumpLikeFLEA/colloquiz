import { NextResponse, type NextRequest } from "next/server";
import { authUserFrom } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { BUNDLE_ERROR_MESSAGES, parseBundleOffersRequest } from "@/lib/payments/salesBundles";
import { saveBundleOffers } from "@/lib/payments/salesBundlesServer";
import { createClient } from "@/lib/supabase/server";

/**
 * POST /api/studio/bundle-offers — one owned count's price of a package (PAY-011, 0355).
 *   { bundleId, ownedCount, lavaOfferId, EUR, USD }  sets that count's prices ("" = not sold in it)
 *   { bundleId, ownedCount, stop: true }             takes that count off sale
 * -> { ok, changed } or { error }.
 *
 * Admin only: the save is admin_set_bundle_offers (145) under the caller's own session.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  if (!(await authUserFrom(supabase))) {
    return NextResponse.json({ error: BUNDLE_ERROR_MESSAGES.forbidden }, { status: 403 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: BUNDLE_ERROR_MESSAGES.invalid_request }, { status: 400 });
  }
  const parsed = parseBundleOffersRequest(body);
  if (!parsed.ok) return NextResponse.json({ error: BUNDLE_ERROR_MESSAGES[parsed.error] }, { status: 400 });
  if (!isUuid(parsed.bundleId)) return NextResponse.json({ error: BUNDLE_ERROR_MESSAGES.invalid_request }, { status: 400 });

  const r = await saveBundleOffers(supabase, parsed.bundleId, parsed.ownedCount, parsed.request);
  if (!r.ok) {
    if (r.error === "failed") console.error("bundle offers: save failed");
    const status = r.error === "forbidden" ? 403 : r.error === "not_found" ? 404 : r.error === "failed" ? 500 : 400;
    return NextResponse.json({ error: BUNDLE_ERROR_MESSAGES[r.error] }, { status });
  }
  return NextResponse.json({ ok: true, changed: r.changed });
}
