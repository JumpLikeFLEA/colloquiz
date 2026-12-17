import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { OFFER_CURRENCIES } from "./checkout";
import {
  toPricedCourses,
  toSalesOrder,
  type CourseOfferRow,
  type OfferRequest,
  type PricedCourse,
  type SalesOrder,
  type SalesOrderRow,
  type salesTotals,
} from "./sales";
import {
  SALES_MONTH_LIMIT,
  SALES_SEARCH_LIMIT,
  chargebackCutoff,
  monthBounds,
  statusesIn,
  stuckCutoff,
  type OrderStatusGroup,
} from "./salesQuery";

/**
 * The Sales page's reads and the price editor's write (PAY-007 0319, PAY-010 0329).
 *
 * Every call is one of migration 134's SECURITY DEFINER functions, made with the caller's own
 * session client (lib/supabase/server's createClient). Each function raises
 * insufficient_privilege (42501) unless the caller's profile says admin, so the boundary is in
 * SQL, as for access passes, seats and costs; nothing here reaches the service role.
 */

/** PostgreSQL's insufficient_privilege: a non-admin, or a signed-out caller. */
const FORBIDDEN = "42501";

export type OrdersQuery = { month: string } | { q: string; status: OrderStatusGroup };

/**
 * One month's orders (UTC, newest first, at most SALES_MONTH_LIMIT), or a search across every
 * month (docs/decisions/0325): the buyer's name or receipt email, matched literally in SQL,
 * and/or a status group, newest first, at most SALES_SEARCH_LIMIT.
 */
export async function getSalesOrders(supabase: SupabaseClient, query: OrdersQuery): Promise<SalesOrder[]> {
  let args: Record<string, unknown>;
  if ("month" in query) {
    const b = monthBounds(query.month);
    if (!b) return [];
    args = { p_from: b.from, p_to: b.to, p_limit: SALES_MONTH_LIMIT };
  } else {
    args = {
      p_statuses: query.status === "all" ? null : statusesIn(query.status),
      p_q: query.q === "" ? null : query.q,
      p_limit: SALES_SEARCH_LIMIT,
    };
  }
  const { data, error } = await supabase.rpc("admin_sales_list", args);
  if (error) throw new Error(`admin_sales_list: ${error.code}`);
  return ((data ?? []) as SalesOrderRow[]).map(toSalesOrder);
}

export type AttentionCounts = { stuck: number; chargebacks: number; held: number };

export type SalesSummary = {
  /** The month ("YYYY-MM", UTC) of the first order ever made; null before any. */
  earliestMonth: string | null;
  /** Money kept across every month (paid and partly refunded, net of refunds), by currency. */
  allTime: ReturnType<typeof salesTotals>;
  /** The attention line's three counts, over every month (docs/decisions/0325). */
  attention: AttentionCounts;
};

type SummaryJson = {
  earliest_at: string | null;
  totals: { currency: string; amount_minor: number | string; count: number | string }[];
  stuck: number;
  chargebacks: number;
  held: number;
};

/** The earliest month, the all-time totals and the attention counts, in one read. */
export async function getSalesSummary(supabase: SupabaseClient, now: Date): Promise<SalesSummary> {
  const { data, error } = await supabase.rpc("admin_sales_summary", {
    p_stuck_before: stuckCutoff(now),
    p_chargeback_since: chargebackCutoff(now),
  });
  if (error) throw new Error(`admin_sales_summary: ${error.code}`);
  const s = data as SummaryJson;
  return {
    earliestMonth: s.earliest_at ? new Date(s.earliest_at).toISOString().slice(0, 7) : null,
    allTime: OFFER_CURRENCIES.flatMap((currency) => {
      const t = s.totals.find((x) => x.currency === currency);
      return t && Number(t.count) > 0 ? [{ currency, amountMinor: Number(t.amount_minor), count: Number(t.count) }] : [];
    }),
    attention: { stuck: s.stuck, chargebacks: s.chargebacks, held: s.held },
  };
}

/** Every self-paced course with its active offers (cohort seats are not sold here, 0317 Decision 3). */
export async function getPricedCourses(supabase: SupabaseClient): Promise<PricedCourse[]> {
  const { data, error } = await supabase.rpc("admin_course_offers_list");
  if (error) throw new Error(`admin_course_offers_list: ${error.code}`);
  return toPricedCourses((data ?? []) as CourseOfferRow[]);
}

export type SaveOffersResult =
  | { ok: true; changed: number }
  | { ok: false; error: "forbidden" | "not_found" | "cohort_course" | "invalid_offer_id" | "invalid_price" | "failed" };

const SAVE_ERRORS = new Set(["not_found", "cohort_course", "invalid_offer_id", "invalid_price"]);

/**
 * Applies a save through admin_set_course_offers (134): in one transaction it keeps an offer
 * whose price and lava id are unchanged, retires every other active offer of that currency
 * (kept, for the orders that point at it) and adds the replacements. A null request takes the
 * course off sale.
 */
export async function saveCourseOffers(supabase: SupabaseClient, courseId: string, request: OfferRequest | null): Promise<SaveOffersResult> {
  const { data, error } = await supabase.rpc("admin_set_course_offers", {
    p_course: courseId,
    p_lava_offer_id: request?.lavaOfferId ?? null,
    p_eur: request?.prices.EUR ?? null,
    p_usd: request?.prices.USD ?? null,
  });
  if (error) return { ok: false, error: error.code === FORBIDDEN ? "forbidden" : "failed" };
  const r = data as { ok: boolean; changed?: number; error?: string };
  if (r.ok) return { ok: true, changed: r.changed ?? 0 };
  return { ok: false, error: SAVE_ERRORS.has(r.error ?? "") ? (r.error as Exclude<SaveOffersResult, { ok: true }>["error"]) : "failed" };
}
