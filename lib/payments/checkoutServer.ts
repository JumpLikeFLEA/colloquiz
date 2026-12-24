/**
 * The checkout pages' reads (PAY-006, docs/decisions/0317), under the caller's own session:
 * `course_offers` is readable by anyone (active rows), `payment_orders` by its buyer only
 * (131's policies), so these never need the service role. Server-only (lib/supabase/server.ts).
 */

import { authUserFrom } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { readBundleQuote, sortOffers, type BundleQuote, type Offer } from "./checkout";
import { parsePaymentsMode } from "./mode";

/** Whether in-app checkout is on (PAYMENTS_MODE, 0316). The buy page and the entry points read it. */
export function paymentsOn(): boolean {
  return parsePaymentsMode(process.env.PAYMENTS_MODE) === "on";
}

/**
 * Whether the signed-in caller's account is deleted (`profiles.deleted_at`, docs/adr/0002), read
 * under their own session (the "owner read/write" policy). The buy pages ask only when the route
 * sent the buyer back with `?error=account_deleted` (PAY-013), so the message is shown on the
 * database's word, not the URL's. `false` for a live account, `null` when it cannot be read
 * (signed out, no row, or a failed read).
 */
export async function isMyAccountDeleted(): Promise<boolean | null> {
  const supabase = await createClient();
  const user = await authUserFrom(supabase);
  if (!user) return null;
  const { data, error } = await supabase.from("profiles").select("deleted_at").eq("id", user.id).maybeSingle();
  if (error) {
    console.error("profiles deleted_at read:", error.code);
    return null;
  }
  return data ? data.deleted_at !== null : null;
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

/** An order sells a course or a bundle, never both (145's payment_orders_one_product). */
export type MyOrder = {
  id: string;
  courseId: string | null;
  bundleId: string | null;
  status: string;
  currency: Offer["currency"];
  amountMinor: number;
};

/** One of the caller's own orders; null for someone else's or a missing one (RLS hides both alike). */
export async function getMyOrder(orderId: string): Promise<MyOrder | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payment_orders")
    .select("id, course_id, bundle_id, status, currency, amount_minor")
    .eq("id", orderId)
    .maybeSingle();
  if (error) throw new Error(`payment_orders read:${error.code}`);
  if (!data) return null;
  return {
    id: data.id,
    courseId: data.course_id ?? null,
    bundleId: data.bundle_id ?? null,
    status: data.status,
    currency: data.currency === "USD" ? "USD" : "EUR",
    amountMinor: data.amount_minor,
  };
}

export type BundleCourse = { id: string; slug: string; title: string; level: string | null; coverImageUrl: string | null };
export type ActiveBundle = { id: string; slug: string; titleEn: string; titleRu: string; courses: BundleCourse[] };

/**
 * An ACTIVE bundle and its courses in order (PAY-011, migration 145: anyone reads active
 * bundles and their items; a course the caller cannot read is left out, and the quote, not
 * this list, decides whether the bundle sells). Null when there is none or the read fails.
 */
export async function getActiveBundle(slug: string): Promise<ActiveBundle | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("course_bundles")
    .select("id, slug, title_en, title_ru, course_bundle_items(position, courses(id, slug, title, level, cover_image_url))")
    .eq("slug", slug)
    .eq("active", true)
    .maybeSingle();
  if (error) {
    console.error("course_bundles read:", error.code);
    return null;
  }
  if (!data) return null;
  type Item = { position: number; courses: Record<string, unknown> | Record<string, unknown>[] | null };
  const items = ((data.course_bundle_items ?? []) as Item[]).slice().sort((a, b) => a.position - b.position);
  const courses = items.flatMap((i) => {
    const c = Array.isArray(i.courses) ? i.courses[0] : i.courses;
    return c && typeof c.id === "string" && typeof c.slug === "string" && typeof c.title === "string"
      ? [
          {
            id: c.id,
            slug: c.slug,
            title: c.title,
            level: typeof c.level === "string" ? c.level : null,
            coverImageUrl: typeof c.cover_image_url === "string" ? c.cover_image_url : null,
          },
        ]
      : [];
  });
  return { id: data.id, slug: data.slug, titleEn: data.title_en, titleRu: data.title_ru, courses };
}

/** A bundle's slug and titles by id, while it is active (145's read policy); null otherwise. */
export async function getBundleTitles(bundleId: string): Promise<{ slug: string; titleEn: string; titleRu: string } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("course_bundles").select("slug, title_en, title_ru").eq("id", bundleId).maybeSingle();
  if (error || !data) return null;
  return { slug: data.slug, titleEn: data.title_en, titleRu: data.title_ru };
}

/** What the caller would pay for the bundle now (145's bundle_quote; the credit rule is SQL's). */
export async function getBundleQuote(slug: string): Promise<BundleQuote> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("bundle_quote", { p_slug: slug });
  if (error) {
    console.error("bundle_quote:", error.code);
    return { ok: false, error: "bundle_unavailable" };
  }
  return readBundleQuote(data);
}

/** The caller's order for this bundle that is waiting at lava, if any (one at most, 145). */
export async function getMyPendingBundleOrderId(bundleId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payment_orders")
    .select("id")
    .eq("bundle_id", bundleId)
    .eq("status", "pending")
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`payment_orders read:${error.code}`);
  return (data?.id as string | undefined) ?? null;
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
