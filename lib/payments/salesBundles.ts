/**
 * The Sales page's Packages tab, the pure part (PAY-011, docs/decisions/0355, migration 145):
 * reading `admin_bundles_list`, and the two request bodies the editor sends,
 *   POST /api/studio/bundles        { slug, titleEn, titleRu, courseIds, active }
 *   POST /api/studio/bundle-offers  { bundleId, ownedCount, lavaOfferId, EUR, USD } or
 *                                   { bundleId, ownedCount, stop: true }
 * SQL validates again and decides (admin_save_bundle, admin_set_bundle_offers); these refuse
 * the obviously malformed before a round trip and give the editor its messages.
 */

import type { OfferCurrency } from "./checkout";
import { OFFER_ERROR_MESSAGES, parseOfferFields, type OfferRequest, type OfferRequestError } from "./sales";

export type BundleOffer = { ownedCount: number; currency: OfferCurrency; amountMinor: number; lavaOfferId: string };
export type BundleCourse = { id: string; title: string; slug: string; published: boolean };
export type AdminBundle = {
  id: string;
  slug: string;
  titleEn: string;
  titleRu: string;
  active: boolean;
  courses: BundleCourse[];
  offers: BundleOffer[];
};

const str = (v: unknown) => (typeof v === "string" ? v : "");
const arr = (v: unknown) => (Array.isArray(v) ? v : []);
const rec = (v: unknown) => (v !== null && typeof v === "object" ? (v as Record<string, unknown>) : {});

/** `admin_bundles_list()`'s JSON array, as the editor uses it; malformed entries are dropped. */
export function toAdminBundles(raw: unknown): AdminBundle[] {
  return arr(raw).flatMap((x) => {
    const b = rec(x);
    if (!str(b.id) || !str(b.slug)) return [];
    return [
      {
        id: str(b.id),
        slug: str(b.slug),
        titleEn: str(b.title_en),
        titleRu: str(b.title_ru),
        active: b.active === true,
        courses: arr(b.courses).flatMap((y) => {
          const c = rec(y);
          return str(c.course_id) ? [{ id: str(c.course_id), title: str(c.title), slug: str(c.slug), published: c.status === "published" }] : [];
        }),
        offers: arr(b.offers).flatMap((y) => {
          const f = rec(y);
          return (f.currency === "EUR" || f.currency === "USD") &&
            typeof f.owned_count === "number" &&
            typeof f.amount_minor === "number" &&
            str(f.lava_offer_id)
            ? [{ ownedCount: f.owned_count, currency: f.currency as OfferCurrency, amountMinor: f.amount_minor, lavaOfferId: str(f.lava_offer_id) }]
            : [];
        }),
      },
    ];
  });
}

/**
 * The price rows the editor shows: one per owned count a buyer can have and still have
 * something to buy, 0 (the full price) to courses − 1 (0355 Decision 1).
 */
export function ownedCountRows(bundle: Pick<AdminBundle, "courses" | "offers">): { ownedCount: number; offers: BundleOffer[] }[] {
  return Array.from({ length: bundle.courses.length }, (_, ownedCount) => ({
    ownedCount,
    offers: bundle.offers.filter((o) => o.ownedCount === ownedCount),
  }));
}

export type BundleRequest = { slug: string; titleEn: string; titleRu: string; courseIds: string[]; active: boolean };
export type BundleRequestError = "invalid_request" | "invalid_slug" | "invalid_title" | "no_courses" | "duplicate_course";

/** Same rules as admin_save_bundle (145): the package key, two titles, ordered distinct courses. */
export function parseBundleRequest(body: unknown): { ok: true; request: BundleRequest } | { ok: false; error: BundleRequestError } {
  if (!body || typeof body !== "object") return { ok: false, error: "invalid_request" };
  const b = body as Record<string, unknown>;
  const slug = str(b.slug).trim();
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 64) return { ok: false, error: "invalid_slug" };
  const titleEn = str(b.titleEn).trim();
  const titleRu = str(b.titleRu).trim();
  if (!titleEn || !titleRu || titleEn.length > 200 || titleRu.length > 200) return { ok: false, error: "invalid_title" };
  if (!Array.isArray(b.courseIds) || b.courseIds.length === 0 || !b.courseIds.every((c) => typeof c === "string" && c)) {
    return { ok: false, error: "no_courses" };
  }
  const courseIds = b.courseIds as string[];
  if (new Set(courseIds).size !== courseIds.length) return { ok: false, error: "duplicate_course" };
  return { ok: true, request: { slug, titleEn, titleRu, courseIds, active: b.active === true } };
}

/** `{ bundleId, ownedCount, ...offer fields }`; `stop: true` takes that owned count off sale. */
export function parseBundleOffersRequest(body: unknown):
  | { ok: true; bundleId: string; ownedCount: number; request: OfferRequest | null }
  | { ok: false; error: OfferRequestError | "invalid_owned_count" } {
  if (!body || typeof body !== "object") return { ok: false, error: "invalid_request" };
  const b = body as Record<string, unknown>;
  if (!str(b.bundleId)) return { ok: false, error: "invalid_request" };
  const ownedCount = b.ownedCount;
  if (typeof ownedCount !== "number" || !Number.isInteger(ownedCount) || ownedCount < 0) {
    return { ok: false, error: "invalid_owned_count" };
  }
  if (b.stop === true) return { ok: true, bundleId: str(b.bundleId), ownedCount, request: null };
  const fields = parseOfferFields(b);
  return fields.ok ? { ok: true, bundleId: str(b.bundleId), ownedCount, request: fields.request } : fields;
}

export const BUNDLE_ERROR_MESSAGES: Record<
  BundleRequestError | OfferRequestError | "invalid_owned_count" | "forbidden" | "not_found" | "cohort_course" | "failed",
  string
> = {
  ...OFFER_ERROR_MESSAGES,
  invalid_slug: "The package key is lowercase letters, digits and hyphens, such as p1.",
  invalid_title: "Give the package a title in English and in Russian.",
  no_courses: "Add at least one course.",
  duplicate_course: "A course is listed twice.",
  invalid_owned_count: "That price row no longer fits the package: reload the page.",
  not_found: "No such package or course.",
  cohort_course: "Cohort courses can't be in a package.",
  no_price: "Give a price in at least one currency, or stop selling at this count.",
  forbidden: "Only an admin can edit packages.",
  failed: "Could not save the package.",
};
