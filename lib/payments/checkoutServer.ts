/**
 * The checkout pages' reads (PAY-006, docs/decisions/0317), under the caller's own session:
 * `course_offers` is readable by anyone (active rows), `payment_orders` by its buyer only
 * (131's policies), so these never need the service role. Server-only (lib/supabase/server.ts).
 */

import { createClient } from "@/lib/supabase/server";
import { sortOffers, type Offer } from "./checkout";
import { parsePaymentsMode } from "./mode";

/** Whether in-app checkout is on (PAYMENTS_MODE, 0316). The buy page and the entry points read it. */
export function paymentsOn(): boolean {
  return parsePaymentsMode(process.env.PAYMENTS_MODE) === "on";
}

/** A course's active offers, EUR first; empty when there are none or the read fails. */
export async function getActiveOffers(courseId: string): Promise<Offer[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("course_offers")
    .select("currency, amount_minor")
    .eq("course_id", courseId)
    .eq("active", true);
  if (error) {
    // Fails soft: no buy link is shown, nothing else on the page breaks.
    console.error("course_offers read:", error.code);
    return [];
  }
  return sortOffers(
    (data ?? []).flatMap((r) =>
      (r.currency === "EUR" || r.currency === "USD") && typeof r.amount_minor === "number"
        ? [{ currency: r.currency as Offer["currency"], amountMinor: r.amount_minor }]
        : [],
    ),
  );
}

export type MyOrder = { id: string; courseId: string; status: string; currency: Offer["currency"]; amountMinor: number };

/** One of the caller's own orders; null for someone else's or a missing one (RLS hides both alike). */
export async function getMyOrder(orderId: string): Promise<MyOrder | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payment_orders")
    .select("id, course_id, status, currency, amount_minor")
    .eq("id", orderId)
    .maybeSingle();
  if (error) throw new Error(`payment_orders read:${error.code}`);
  if (!data) return null;
  return {
    id: data.id,
    courseId: data.course_id,
    status: data.status,
    currency: data.currency === "USD" ? "USD" : "EUR",
    amountMinor: data.amount_minor,
  };
}

/** The caller's order for this course that is waiting at lava, if any (one at most, 0315 Decision 4). */
export async function getMyPendingOrderId(courseId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payment_orders")
    .select("id")
    .eq("course_id", courseId)
    .eq("status", "pending")
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`payment_orders read:${error.code}`);
  return (data?.id as string | undefined) ?? null;
}
