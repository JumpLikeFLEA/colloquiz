import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { parsePaymentsMode } from "@/lib/payments/mode";
import { handleDelivery } from "@/lib/payments/lava/handleDelivery";
import { supabaseDeliveryDeps } from "@/lib/payments/lava/supabaseDeps";
import { lavaApiOrigin } from "@/lib/payments/lava/origin";

export const runtime = "nodejs";

/** lava's bodies are a few hundred bytes; anything far larger is not lava. */
const MAX_BODY_BYTES = 64 * 1024;

/**
 * POST /api/payments/lava/webhook — lava.top's webhook (PAY-005, docs/decisions/0316).
 *
 * lava's webhooks are not signed, so the shared secret (LAVA_WEBHOOK_SECRET, sent as X-Api-Key
 * or Basic) is checked first, and a payment opens a course only after the invoice is read back
 * from lava with LAVA_API_KEY (lib/payments/lava/handleDelivery.ts has the rules and the status
 * codes). No session: proxy.ts does not run on /api, and the caller is lava, so the effects are
 * migration 131's service-role functions. While PAYMENTS_MODE is not `on`, every request is a
 * 404, answered before the body is read and before anything is stored.
 *
 * Nothing from the body or the headers is logged; only outcome codes.
 */
export async function POST(request: NextRequest) {
  const noStore = { "Cache-Control": "no-store" };
  if (parsePaymentsMode(process.env.PAYMENTS_MODE) !== "on") {
    return NextResponse.json({ error: "Not found" }, { status: 404, headers: noStore });
  }

  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Too large" }, { status: 413, headers: noStore });
  }
  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, "utf8") > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Too large" }, { status: 413, headers: noStore });
  }

  const log = (code: string) => console.info(`lava webhook: ${code}`);
  let result;
  try {
    result = await handleDelivery(
      {
        apiKey: request.headers.get("x-api-key"),
        authorization: request.headers.get("authorization"),
        rawBody,
      },
      supabaseDeliveryDeps(createAdminClient(), {
        secret: process.env.LAVA_WEBHOOK_SECRET,
        apiKey: process.env.LAVA_API_KEY,
        fetch,
        log,
        origin: lavaApiOrigin(process.env.LAVA_API_ORIGIN),
      }),
    );
  } catch {
    // createAdminClient without its env, or anything else unforeseen; lava retries.
    log("unavailable");
    return NextResponse.json({ ok: false }, { status: 503, headers: noStore });
  }
  return NextResponse.json({ ok: result.status === 200, outcome: result.outcome }, { status: result.status, headers: noStore });
}
