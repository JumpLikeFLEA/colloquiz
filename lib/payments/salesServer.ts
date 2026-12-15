import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { authUserFrom } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { OfferCurrency } from "./checkout";
import {
  SALES_PAGE_SIZE,
  planOfferChanges,
  toSalesOrder,
  type OfferRequest,
  type PricedCourse,
  type SalesOrder,
  type SalesOrderRow,
} from "./sales";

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

/** The latest orders, newest first. */
export async function getSalesOrders(admin: SupabaseClient): Promise<SalesOrder[]> {
  const { data, error } = await admin
    .from("payment_orders")
    .select(
      "id, status, currency, amount_minor, reversed_minor, created_at, paid_at, receipt_email, user_id, " +
        "course:courses(title, slug), buyer:profiles(display_name)",
    )
    .order("created_at", { ascending: false })
    .limit(SALES_PAGE_SIZE);
  if (error) throw new Error(`payment_orders read: ${error.code}`);
  return ((data ?? []) as unknown as SalesOrderRow[]).map(toSalesOrder);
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
