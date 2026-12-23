import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { authUserFrom } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseSurfaceLang, SURFACE_LANG_COOKIE } from "@/lib/alliengll/surfaceLang";
import { parsePaymentsMode } from "@/lib/payments/mode";
import { buyerLanguage, isSameOriginPost, parseCheckoutForm, productBuyPath } from "@/lib/payments/checkout";
import { runCheckout } from "@/lib/payments/checkoutFlow";
import { supabaseCheckoutDeps } from "@/lib/payments/checkoutDeps";
import { lavaApiOrigin } from "@/lib/payments/lava/origin";

export const runtime = "nodejs";

/**
 * POST /api/payments/lava/checkout — the buy page's form (PAY-006, docs/decisions/0317), for a
 * course or a bundle (PAY-011, docs/decisions/0355: the form sends course or undle).
 *
 * A plain HTML form POST, the /api/access-passes/claim shape: no client JS. The buyer must be
 * signed in (signed out: to /login with `next` = the buy page). The steps are
 * lib/payments/checkoutFlow.ts: create the order, create lava's invoice with a return URL
 * carrying our order id, store the invoice id, and answer 303 to lava's payment page. Every
 * other outcome is a 303 to one of our pages. A 404 while PAYMENTS_MODE is not `on`.
 *
 * The order is made with the service-role client (131's functions are service_role only) for
 * the user the session's JWT names; nothing from the form decides who is buying. Logs carry
 * outcome codes only, never the email or the key.
 */
export async function POST(request: NextRequest) {
  const noStore = { "Cache-Control": "no-store" };
  if (parsePaymentsMode(process.env.PAYMENTS_MODE) !== "on") {
    return NextResponse.json({ error: "Not found" }, { status: 404, headers: noStore });
  }
  const { origin } = new URL(request.url);
  if (!isSameOriginPost(request.headers.get("origin"), origin)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: noStore });
  }

  let form: FormData | null = null;
  try {
    form = await request.formData();
  } catch {
    // Not a form body: treated as an empty form below.
  }
  const parsed = parseCheckoutForm(form ?? new FormData());
  if (!parsed.product) return NextResponse.redirect(`${origin}/courses`, 303);
  const buy = productBuyPath(parsed.product);

  const supabase = await createClient();
  const user = await authUserFrom(supabase);
  if (!user) {
    return NextResponse.redirect(`${origin}/login?${new URLSearchParams({ next: buy }).toString()}`, 303);
  }
  if (!parsed.ok) {
    return NextResponse.redirect(`${origin}${buy}?${new URLSearchParams({ error: parsed.error }).toString()}`, 303);
  }

  const lang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);
  const log = (code: string) => console.info(`lava checkout: ${code}`);
  let result;
  try {
    result = await runCheckout(
      {
        userId: user.id,
        product: parsed.product,
        currency: parsed.currency,
        email: parsed.email,
        buyerLanguage: buyerLanguage(lang),
        origin,
      },
      supabaseCheckoutDeps(createAdminClient(), {
        apiKey: process.env.LAVA_API_KEY,
        origin: lavaApiOrigin(process.env.LAVA_API_ORIGIN),
        fetch,
        log,
      }),
    );
  } catch {
    // createAdminClient without its env, or anything else unforeseen.
    log("unavailable");
    return NextResponse.redirect(`${origin}${buy}?error=unavailable`, 303);
  }
  const res = NextResponse.redirect(result.external ? result.to : `${origin}${result.to}`, 303);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
