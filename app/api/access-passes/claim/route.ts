import { NextResponse, type NextRequest } from "next/server";
import { authUserFrom } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PASS_TOKEN_PATTERN, passPath } from "@/lib/accessPasses";

/**
 * The pass page's button posts a plain HTML form here (docs/decisions/0307),
 * the /api/invites/claim shape: claiming needs no client JS, and a GET never
 * writes, so a link preview can't spend the link.
 *
 * claim_access_pass (125) does all of it in one call. On success the browser
 * is sent to the catalogue with a 303. On any refusal it goes back to the
 * page, which asks access_pass_preview again and shows that state, so the
 * reason shown is SQL's.
 */
export async function POST(request: NextRequest) {
  const { origin } = new URL(request.url);
  let token = "";
  try {
    const raw = (await request.formData()).get("token");
    if (typeof raw === "string") token = raw;
  } catch {
    // Not a form body: treated as a malformed token below.
  }
  if (!PASS_TOKEN_PATTERN.test(token)) return NextResponse.redirect(`${origin}/`, 303);
  const back = `${origin}${passPath(token)}`;

  const supabase = await createClient();
  const user = await authUserFrom(supabase);
  if (!user) {
    const params = new URLSearchParams({ next: passPath(token) });
    return NextResponse.redirect(`${origin}/login?${params.toString()}`, 303);
  }

  const { data, error } = await supabase.rpc("claim_access_pass", { p_token: token });
  if (error) {
    console.error("claim_access_pass failed", error.message);
    return NextResponse.redirect(back, 303);
  }
  return NextResponse.redirect((data as { ok?: boolean } | null)?.ok ? `${origin}/courses` : back, 303);
}
