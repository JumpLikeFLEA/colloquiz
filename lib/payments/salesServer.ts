import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { authUserFrom } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { OfferCurrency } from "./checkout";
import {
  planOfferChanges,
  salesTotals,
  toSalesOrder,
  type OfferRequest,
  type PricedCourse,
  type SalesOrder,
  type SalesOrderRow,
} from "./sales";
import {
  SALES_MONTH_LIMIT,
  SALES_SEARCH_LIMIT,
  chargebackCutoff,
  monthBounds,
  safeSearchTerm,
  statusesIn,
  stuckCutoff,
  type OrderStatusGroup,
} from "./salesQuery";

/**
 * The Sales page's reads and the price editor's write (PAY-007, docs/decisions/0319).
 *
 * payment_orders is readable only by its buyer and course_offers has no write grant (131), so
 * both go through the service role, and the service role is reached only through
 * `serviceClientForAdmin()`: the caller's own session must say `profiles.role = 'admin'` first,
 * the same read getCourseAccess() gates every admin page on. There is no SQL admin function
 * behind it as there is for passes and seats (0319 Decision 3: that is a migration, proposed as
 * its own card), so this check IS the boundary: nothing else may call createAdminClient() for
 * these tables on a user's behalf.
 */

/** The service-role client, or null unless the signed-in caller is an admin. */
export async function serviceClientForAdmin(): Promise<SupabaseClient | null> {
  const supabase = await createClient();
  const user = await authUserFrom(supabase);
  if (!user) return null;
  const { data, error } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (error || data?.role !== "admin") return null;
  return createAdminClient();
}

const ORDER_COLUMNS =
  "id, status, currency, amount_minor, reversed_minor, created_at, paid_at, reversed_at, receipt_email, " +
  "lava_invoice_id, held_reversal_kind, held_reversal_amount_minor, held_reversal_at, user_id, " +
  "course:courses(title, slug), buyer:profiles(display_name)";

/** How many accounts a name search may match before the order read; a narrower search finds the rest. */
const NAME_MATCH_LIMIT = 50;

export type OrdersQuery = { month: string } | { q: string; status: OrderStatusGroup };

/**
 * One month's orders (UTC, newest first), or a search across every month (docs/decisions/0325):
 * the buyer's name or receipt email, and/or a status group, newest first, at most
 * SALES_SEARCH_LIMIT. A name lives on profiles, which an `or()` over payment_orders cannot
 * reach, so the matching account ids are read first and joined in as `user_id.in.(…)`.
 */
export async function getSalesOrders(admin: SupabaseClient, query: OrdersQuery): Promise<SalesOrder[]> {
  let req = admin.from("payment_orders").select(ORDER_COLUMNS);

  if ("month" in query) {
    const b = monthBounds(query.month);
    if (!b) return [];
    req = req.gte("created_at", b.from).lt("created_at", b.to);
  } else {
    if (query.status !== "all") req = req.in("status", statusesIn(query.status));
    const term = safeSearchTerm(query.q);
    if (query.q !== "" && term === "") return [];
    if (term !== "") {
      const { data: people, error: peopleError } = await admin
        .from("profiles")
        .select("id")
        .ilike("display_name", `%${term}%`)
        .limit(NAME_MATCH_LIMIT);
      if (peopleError) throw new Error(`profiles search: ${peopleError.code}`);
      const ids = (people ?? []).map((p) => p.id as string);
      const clauses = [`receipt_email.ilike.*${term}*`];
      if (ids.length > 0) clauses.push(`user_id.in.(${ids.join(",")})`);
      req = req.or(clauses.join(","));
    }
  }

  const { data, error } = await req
    .order("created_at", { ascending: false })
    .limit("month" in query ? SALES_MONTH_LIMIT : SALES_SEARCH_LIMIT);
  if (error) throw new Error(`payment_orders read: ${error.code}`);
  return ((data ?? []) as unknown as SalesOrderRow[]).map(toSalesOrder);
}

/**
 * Money kept across every month: paid and partly refunded orders, net of refunds. Read in
 * pages of 1000, PostgREST's row cap, so the figure never stops at the first page.
 */
export async function getAllTimeTotals(admin: SupabaseClient): Promise<ReturnType<typeof salesTotals>> {
  const PAGE = 1000;
  const rows: { status: string; currency: string; amount_minor: number; reversed_minor: number }[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await admin
      .from("payment_orders")
      .select("id, status, currency, amount_minor, reversed_minor")
      .in("status", statusesIn("paid"))
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`payment_orders totals: ${error.code}`);
    rows.push(...(data ?? []));
    if ((data ?? []).length < PAGE) break;
  }
  return salesTotals(
    rows.map((r) => ({
      status: r.status,
      currency: r.currency === "USD" ? "USD" : "EUR",
      amountMinor: r.amount_minor,
      reversedMinor: r.reversed_minor,
    })),
  );
}

/** The month ("YYYY-MM", UTC) of the first order ever made; null before any. */
export async function getEarliestOrderMonth(admin: SupabaseClient): Promise<string | null> {
  const { data, error } = await admin
    .from("payment_orders")
    .select("created_at")
    .order("created_at", { ascending: true })
    .limit(1);
  if (error) throw new Error(`payment_orders earliest: ${error.code}`);
  const first = data?.[0]?.created_at as string | undefined;
  return first ? new Date(first).toISOString().slice(0, 7) : null;
}

export type AttentionCounts = { stuck: number; chargebacks: number; held: number };

/** The attention line's three counts, over every month (docs/decisions/0325). */
export async function getAttentionCounts(admin: SupabaseClient, now: Date): Promise<AttentionCounts> {
  const count = () => admin.from("payment_orders").select("id", { count: "exact", head: true });
  const [stuck, chargebacks, held] = await Promise.all([
    count().in("status", statusesIn("open")).lt("created_at", stuckCutoff(now)),
    count().eq("status", "charged_back").gte("reversed_at", chargebackCutoff(now)),
    count().not("held_reversal_kind", "is", null),
  ]);
  for (const r of [stuck, chargebacks, held]) {
    if (r.error) throw new Error(`payment_orders attention: ${r.error.code}`);
  }
  return { stuck: stuck.count ?? 0, chargebacks: chargebacks.count ?? 0, held: held.count ?? 0 };
}

/** Every self-paced course with its active offers (cohort seats are not sold here, 0317 Decision 3). */
export async function getPricedCourses(admin: SupabaseClient): Promise<PricedCourse[]> {
  const [courses, offers] = await Promise.all([
    admin.from("courses").select("id, title, status").eq("format", "self_paced").order("title"),
    admin.from("course_offers").select("id, course_id, currency, amount_minor, lava_offer_id").eq("active", true),
  ]);
  if (courses.error) throw new Error(`courses read: ${courses.error.code}`);
  if (offers.error) throw new Error(`course_offers read: ${offers.error.code}`);
  return (courses.data ?? []).map((c) => ({
    id: c.id as string,
    title: c.title as string,
    published: c.status === "published",
    offers: (offers.data ?? [])
      .filter((o) => o.course_id === c.id)
      .map((o) => ({
        id: o.id as string,
        currency: o.currency as OfferCurrency,
        amountMinor: o.amount_minor as number,
        lavaOfferId: o.lava_offer_id as string,
      })),
  }));
}

export type SaveOffersResult = { ok: true; changed: number } | { ok: false; error: "not_found" | "cohort_course" | "failed" };

/**
 * Applies a save: retires the offers that change (kept, for the orders that point at them) and
 * adds their replacements. The partial unique index (one active offer per course and currency)
 * means the retire must come first; if an add then fails, the retired rows are made active
 * again, so a failed save leaves the prices as they were.
 */
export async function saveCourseOffers(admin: SupabaseClient, courseId: string, request: OfferRequest | null): Promise<SaveOffersResult> {
  const course = await admin.from("courses").select("id, format").eq("id", courseId).maybeSingle();
  if (course.error) return { ok: false, error: "failed" };
  if (!course.data) return { ok: false, error: "not_found" };
  if (course.data.format !== "self_paced") return { ok: false, error: "cohort_course" };

  const active = await admin
    .from("course_offers")
    .select("id, currency, amount_minor, lava_offer_id")
    .eq("course_id", courseId)
    .eq("active", true);
  if (active.error) return { ok: false, error: "failed" };
  const plan = planOfferChanges(
    (active.data ?? []).map((o) => ({
      id: o.id as string,
      currency: o.currency as OfferCurrency,
      amountMinor: o.amount_minor as number,
      lavaOfferId: o.lava_offer_id as string,
    })),
    request,
  );
  if (plan.retire.length === 0 && plan.add.length === 0) return { ok: true, changed: 0 };

  if (plan.retire.length > 0) {
    const r = await admin.from("course_offers").update({ active: false }).in("id", plan.retire);
    if (r.error) return { ok: false, error: "failed" };
  }
  if (plan.add.length > 0) {
    const a = await admin.from("course_offers").insert(
      plan.add.map((o) => ({ course_id: courseId, currency: o.currency, amount_minor: o.amountMinor, lava_offer_id: o.lavaOfferId })),
    );
    if (a.error) {
      if (plan.retire.length > 0) await admin.from("course_offers").update({ active: true }).in("id", plan.retire);
      return { ok: false, error: "failed" };
    }
  }
  return { ok: true, changed: plan.retire.length + plan.add.length };
}
