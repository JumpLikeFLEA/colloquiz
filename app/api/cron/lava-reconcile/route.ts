import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { lavaApiOrigin } from "@/lib/payments/lava/origin";
import { reconcile } from "@/lib/payments/reconcile";
import { supabaseReconcileDeps } from "@/lib/payments/reconcileDeps";

export const runtime = "nodejs";

/**
 * GET /api/cron/lava-reconcile — the daily lava reconcile (PAY-007, docs/decisions/0319),
 * scheduled in vercel.json. Pending orders an hour old and orders paid in the last 7 days are
 * read back from lava; a payment whose webhook never arrived is applied, an abandoned checkout
 * is closed, and any disagreement is logged (lib/payments/reconcile.ts has the rules).
 *
 * The voice-analysis-sweep guard: without CRON_SECRET, and its Bearer header, it refuses
 * everything. Not behind PAYMENTS_MODE, like the return page (0317 Decision 7): switching
 * payments off must not strand an order someone has paid. Orders exist only once it was on.
 *
 * Logs carry an outcome code and our order id only. 500 when any order could not be checked
 * (lava or the database unreachable), so the failed run shows in Vercel's cron log.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const noStore = { "Cache-Control": "no-store" };
  let summary;
  try {
    summary = await reconcile(
      supabaseReconcileDeps(createAdminClient(), {
        apiKey: process.env.LAVA_API_KEY,
        fetch,
        origin: lavaApiOrigin(process.env.LAVA_API_ORIGIN),
        log: (code, orderId) => {
          const line = `lava reconcile: ${code} ${orderId}`;
          if (code.startsWith("mismatch:") || code.startsWith("unavailable:") || code === "error") console.error(line);
          else console.info(line);
        },
      }),
      new Date(),
    );
  } catch (e) {
    console.error("lava reconcile: list failed", e instanceof Error ? e.message : "error");
    return NextResponse.json({ error: "lava reconcile failed" }, { status: 500, headers: noStore });
  }
  if (summary.capped) console.error("lava reconcile: more orders than one run takes; the rest wait for tomorrow");

  const { outcomes, ...counts } = summary;
  return NextResponse.json(
    { ...counts, outcomes },
    { status: summary.unavailable > 0 ? 500 : 200, headers: noStore },
  );
}
