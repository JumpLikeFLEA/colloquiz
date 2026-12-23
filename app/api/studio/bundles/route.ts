import { NextResponse, type NextRequest } from "next/server";
import { authUserFrom } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { BUNDLE_ERROR_MESSAGES, parseBundleRequest } from "@/lib/payments/salesBundles";
import { saveBundle } from "@/lib/payments/salesBundlesServer";
import { createClient } from "@/lib/supabase/server";

/**
 * POST /api/studio/bundles — the Sales page's package editor (PAY-011, docs/decisions/0355).
 *   { slug, titleEn, titleRu, courseIds, active }  creates the package for its key, or updates it
 * -> { ok, bundleId } or { error }.
 *
 * Admin only: the save is admin_save_bundle (145), called with the caller's own session; it
 * refuses a non-admin (403 here). A signed-out caller is refused before the body is read.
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
  const parsed = parseBundleRequest(body);
  if (!parsed.ok) return NextResponse.json({ error: BUNDLE_ERROR_MESSAGES[parsed.error] }, { status: 400 });
  if (!parsed.request.courseIds.every(isUuid)) {
    return NextResponse.json({ error: BUNDLE_ERROR_MESSAGES.invalid_request }, { status: 400 });
  }

  const r = await saveBundle(supabase, parsed.request);
  if (!r.ok) {
    if (r.error === "failed") console.error("bundles: save failed");
    const status = r.error === "forbidden" ? 403 : r.error === "not_found" ? 404 : r.error === "failed" ? 500 : 400;
    return NextResponse.json({ error: BUNDLE_ERROR_MESSAGES[r.error] }, { status });
  }
  return NextResponse.json({ ok: true, bundleId: r.bundleId });
}
