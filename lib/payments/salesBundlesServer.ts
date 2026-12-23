import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { OfferRequest } from "./sales";
import { toAdminBundles, type AdminBundle, type BundleRequest } from "./salesBundles";

/**
 * The Packages tab's reads and saves (PAY-011, docs/decisions/0355), through migration 145's
 * admin functions under the CALLER's session, never the service role (0329): each checks the
 * admin role itself and raises insufficient_privilege (42501) for anyone else.
 */

const FORBIDDEN = "42501";

export async function getAdminBundles(supabase: SupabaseClient): Promise<AdminBundle[]> {
  const { data, error } = await supabase.rpc("admin_bundles_list");
  if (error) throw new Error(`admin_bundles_list: ${error.code}`);
  return toAdminBundles(data);
}

type SaveError = "forbidden" | "not_found" | "cohort_course" | "failed" | "invalid_slug" | "invalid_title" | "no_courses" | "duplicate_course";

export type SaveBundleResult = { ok: true; bundleId: string } | { ok: false; error: SaveError };

const SAVE_ERRORS = new Set(["invalid_slug", "invalid_title", "no_courses", "duplicate_course", "not_found", "cohort_course"]);

/** admin_save_bundle: creates the bundle for its key or updates it; the course list replaces the old one. */
export async function saveBundle(supabase: SupabaseClient, r: BundleRequest): Promise<SaveBundleResult> {
  const { data, error } = await supabase.rpc("admin_save_bundle", {
    p_slug: r.slug,
    p_title_en: r.titleEn,
    p_title_ru: r.titleRu,
    p_courses: r.courseIds,
    p_active: r.active,
  });
  if (error) {
    // A course the trigger refuses (0317 Decision 3) after the function's own check: a race.
    if (error.message?.includes("bundle_cohort_course")) return { ok: false, error: "cohort_course" };
    return { ok: false, error: error.code === FORBIDDEN ? "forbidden" : "failed" };
  }
  const d = (data ?? {}) as { ok?: boolean; bundle_id?: string; error?: string };
  if (d.ok && typeof d.bundle_id === "string") return { ok: true, bundleId: d.bundle_id };
  return { ok: false, error: SAVE_ERRORS.has(d.error ?? "") ? (d.error as SaveError) : "failed" };
}

type OffersError = "forbidden" | "not_found" | "invalid_offer_id" | "invalid_price" | "invalid_owned_count" | "failed";
export type SaveBundleOffersResult = { ok: true; changed: number } | { ok: false; error: OffersError };

const OFFERS_ERRORS = new Set(["not_found", "invalid_offer_id", "invalid_price", "invalid_owned_count"]);

/** admin_set_bundle_offers: one owned count's offer in both currencies; null takes it off sale. */
export async function saveBundleOffers(
  supabase: SupabaseClient,
  bundleId: string,
  ownedCount: number,
  request: OfferRequest | null,
): Promise<SaveBundleOffersResult> {
  const { data, error } = await supabase.rpc("admin_set_bundle_offers", {
    p_bundle: bundleId,
    p_owned_count: ownedCount,
    p_lava_offer_id: request?.lavaOfferId ?? null,
    p_eur: request?.prices.EUR ?? null,
    p_usd: request?.prices.USD ?? null,
  });
  if (error) return { ok: false, error: error.code === FORBIDDEN ? "forbidden" : "failed" };
  const d = (data ?? {}) as { ok?: boolean; changed?: number; error?: string };
  if (d.ok) return { ok: true, changed: d.changed ?? 0 };
  return { ok: false, error: OFFERS_ERRORS.has(d.error ?? "") ? (d.error as OffersError) : "failed" };
}
