/**
 * The checkout's pure rules (PAY-006, docs/decisions/0317): what the buy form may send, what
 * migration 131's `create_payment_order` answers mean to the buyer, and which of the return
 * page's states an order's status is. No I/O; the route (app/api/payments/lava/checkout) and
 * the two pages call these.
 */

import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import type { OfferCurrency } from "./lava/client";

export type { OfferCurrency };
export const OFFER_CURRENCIES: readonly OfferCurrency[] = ["EUR", "USD"];

export function buyPath(courseSlug: string): string {
  return `/courses/${encodeURIComponent(courseSlug)}/buy`;
}

export function purchasePath(courseSlug: string, orderId: string): string {
  return `/courses/${encodeURIComponent(courseSlug)}/purchase?${new URLSearchParams({ order: orderId }).toString()}`;
}

/**
 * What a checkout sells: one course, or a bundle (PAY-011, migration 145, docs/decisions/0355).
 * A bundle's slug is its package key (`p1`..`p6`, lib/onboarding/routes.ts).
 */
export type CheckoutProduct = { kind: "course" | "bundle"; slug: string };

/** A bundle's buy page. Nothing on the English surface links to it yet (PAY-011, 0355). */
export function bundleBuyPath(bundleSlug: string): string {
  return `/packages/${encodeURIComponent(bundleSlug)}/buy`;
}

export function bundlePurchasePath(bundleSlug: string, orderId: string): string {
  return `/packages/${encodeURIComponent(bundleSlug)}/purchase?${new URLSearchParams({ order: orderId }).toString()}`;
}

export function productBuyPath(p: CheckoutProduct): string {
  return p.kind === "bundle" ? bundleBuyPath(p.slug) : buyPath(p.slug);
}

export function productPurchasePath(p: CheckoutProduct, orderId: string): string {
  return p.kind === "bundle" ? bundlePurchasePath(p.slug, orderId) : purchasePath(p.slug, orderId);
}

/** The order id a return URL may carry: a UUID, nothing else reaches a query. */
export const ORDER_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The buy page's error codes, carried back in `?error=`. Anything else shows nothing. */
export const CHECKOUT_ERRORS = [
  "account_deleted",
  "invalid_currency",
  "invalid_email",
  "no_consent",
  "no_offer",
  "other_order_pending",
  "unavailable",
] as const;
export type CheckoutError = (typeof CHECKOUT_ERRORS)[number];

export function parseCheckoutError(raw: string | null | undefined): CheckoutError | null {
  return (CHECKOUT_ERRORS as readonly string[]).includes(raw ?? "") ? (raw as CheckoutError) : null;
}

/** The same rule as `create_payment_order` (131), so a bad address is caught before an order is made. */
export function isReceiptEmail(raw: string): boolean {
  const v = raw.trim().toLowerCase();
  return v.length >= 3 && v.length <= 320 && /^[^@\s]+@[^@\s]+$/.test(v);
}

type FormLike = { get(name: string): unknown };

export type CheckoutForm =
  | { ok: true; product: CheckoutProduct; currency: OfferCurrency; email: string }
  | { ok: false; product: CheckoutProduct | null; error: CheckoutError };

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * The buy form's fields: `course` (the slug) or `bundle` (the package key, PAY-011), exactly
 * one; `currency`, `email`, `consent` (the checkbox, sent only when ticked). The consent is
 * required of every buyer (0317 Decision 1). The slug limits are the tables' (courses: 200,
 * course_bundles: 64, migration 145).
 */
export function parseCheckoutForm(form: FormLike): CheckoutForm {
  const str = (name: string) => {
    const v = form.get(name);
    return typeof v === "string" ? v : "";
  };
  const course = str("course").trim();
  const bundle = str("bundle").trim();
  let product: CheckoutProduct | null = null;
  if (course && !bundle && SLUG.test(course) && course.length <= 200) product = { kind: "course", slug: course };
  if (bundle && !course && SLUG.test(bundle) && bundle.length <= 64) product = { kind: "bundle", slug: bundle };
  if (!product) return { ok: false, product: null, error: "no_offer" };
  const currency = str("currency");
  if (currency !== "EUR" && currency !== "USD") return { ok: false, product, error: "invalid_currency" };
  const email = str("email").trim();
  if (!isReceiptEmail(email)) return { ok: false, product, error: "invalid_email" };
  if (str("consent") !== "yes") return { ok: false, product, error: "no_consent" };
  return { ok: true, product, currency, email };
}

/**
 * A form POST is accepted only from our own pages. The session cookie is SameSite=Lax, so a
 * cross-site POST arrives signed out anyway; this refuses it before anything else happens.
 * A browser that sends no Origin (none of the engines we test) is let through to that check.
 */
export function isSameOriginPost(originHeader: string | null, requestOrigin: string): boolean {
  return originHeader === null || originHeader === requestOrigin;
}

/**
 * `create_payment_order`'s and `create_bundle_payment_order`'s answer (131, 145), as the route
 * acts on it. `other_pending`: another of the buyer's open checkouts would open a course this
 * one sells, a course order against a bundle order or the reverse (0355 Decision 8).
 */
export type OrderOutcome =
  | { kind: "created"; orderId: string; lavaOfferId: string; currency: OfferCurrency }
  | { kind: "has_access" }
  | { kind: "pending"; orderId: string }
  | { kind: "other_pending"; orderId: string }
  | { kind: "no_offer" }
  | { kind: "invalid_email" }
  | { kind: "invalid_currency" }
  | { kind: "account_deleted" }
  | { kind: "unavailable"; reason: string };

/**
 * Why an answer reads as `unavailable`, for the log only (PAY-013): the function's own `error`
 * when it is an unrecognised code, else what was wrong with the answer. Only `[a-z0-9_]` up to
 * 64 characters is passed through, so a log line carries a code and never a value.
 */
function unavailable(reason: unknown): OrderOutcome {
  return { kind: "unavailable", reason: typeof reason === "string" && /^[a-z0-9_]{1,64}$/.test(reason) ? reason : "unreadable" };
}

/**
 * `user_not_found` is the functions' first check (131, 145): no profiles row for the user, or one
 * with `deleted_at` set. A signed-in caller with no row is not a state the app makes
 * (`handle_new_user` makes every row), so the buyer is told the account was deleted
 * (PAY-013; the first live checkout, 2026-12-15, hit exactly this).
 */
export function readOrderOutcome(raw: unknown): OrderOutcome {
  const o = raw !== null && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  if (o.ok === true) {
    const orderId = typeof o.order_id === "string" ? o.order_id : "";
    const lavaOfferId = typeof o.lava_offer_id === "string" ? o.lava_offer_id : "";
    const currency = o.currency === "EUR" || o.currency === "USD" ? o.currency : null;
    return orderId && lavaOfferId && currency ? { kind: "created", orderId, lavaOfferId, currency } : unavailable("created_unreadable");
  }
  switch (o.error) {
    case "user_not_found":
      return { kind: "account_deleted" };
    case "has_access":
      return { kind: "has_access" };
    case "order_pending":
      return typeof o.order_id === "string" ? { kind: "pending", orderId: o.order_id } : unavailable("order_pending_no_id");
    case "other_order_pending":
      return typeof o.order_id === "string" ? { kind: "other_pending", orderId: o.order_id } : unavailable("other_order_pending_no_id");
    case "no_offer":
    case "course_not_found":
    case "bundle_not_found":
    case "bundle_unavailable":
      return { kind: "no_offer" };
    case "invalid_email":
      return { kind: "invalid_email" };
    case "invalid_currency":
      return { kind: "invalid_currency" };
    default:
      return unavailable(o.error === undefined ? "no_error" : o.error);
  }
}

/**
 * The return page's state from OUR order row, never from lava's redirect (lava plan, "Checkout
 * UX"). A partial refund keeps access (0315 Decision 6), so it reads as paid.
 */
export type PurchaseState = "paid" | "pending" | "failed" | "reversed";

export function purchaseState(status: string): PurchaseState {
  switch (status) {
    case "paid":
    case "partially_refunded":
      return "paid";
    case "created":
    case "pending":
      return "pending";
    case "refunded":
    case "charged_back":
      return "reversed";
    default:
      return "failed";
  }
}

/**
 * A price from minor units. Two forms (VIS-008, docs/decisions/0327):
 *   "code"  (default) Studio's sales, where the owner reads codes: "€19", "US$19.50", "19 €"
 *   "short" every buyer-facing price: "€19", "$19.50"; Russian "19 €", "19 $"
 */
export function formatPrice(
  amountMinor: number,
  currency: OfferCurrency,
  lang: SurfaceLang,
  form: "code" | "short" = "code",
): string {
  const whole = amountMinor % 100 === 0;
  return new Intl.NumberFormat(lang === "ru" ? "ru-RU" : "en-GB", {
    style: "currency",
    currency,
    currencyDisplay: form === "short" ? "narrowSymbol" : "symbol",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amountMinor / 100);
}

export type Offer = { currency: OfferCurrency; amountMinor: number };

/** The offers in a fixed order, EUR first: the order the buy page lists them in. */
export function sortOffers<T extends Offer>(offers: readonly T[]): T[] {
  return [...offers].sort((a, b) => OFFER_CURRENCIES.indexOf(a.currency) - OFFER_CURRENCIES.indexOf(b.currency));
}

/**
 * `bundle_quote(slug)` (145) read for the bundle's buy page: what the caller would pay now.
 * `offers` holds the offers for the caller's owned count only, EUR first; empty means no price
 * is set for that count. `left` is the courses the purchase would open, in the bundle's order;
 * empty means the caller owns every course. An unreadable answer is `unavailable`, never a price.
 */
export type BundleQuote =
  | { ok: true; bundleId: string; ownedCount: number; left: string[]; offers: Offer[] }
  | { ok: false; error: "bundle_not_found" | "bundle_unavailable" };

export function readBundleQuote(raw: unknown): BundleQuote {
  const o = raw !== null && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  if (o.ok !== true) return { ok: false, error: o.error === "bundle_not_found" ? "bundle_not_found" : "bundle_unavailable" };
  const bundleId = typeof o.bundle_id === "string" ? o.bundle_id : "";
  const ownedCount = typeof o.owned_count === "number" && Number.isInteger(o.owned_count) && o.owned_count >= 0 ? o.owned_count : -1;
  const left = Array.isArray(o.left) && o.left.every((x) => typeof x === "string") ? (o.left as string[]) : null;
  const offers = Array.isArray(o.offers) ? o.offers : null;
  if (!bundleId || ownedCount < 0 || !left || !offers) return { ok: false, error: "bundle_unavailable" };
  return {
    ok: true,
    bundleId,
    ownedCount,
    left,
    offers: sortOffers(
      offers.flatMap((f: unknown) => {
        const r = f !== null && typeof f === "object" ? (f as Record<string, unknown>) : {};
        return (r.currency === "EUR" || r.currency === "USD") && typeof r.amount_minor === "number" && r.amount_minor > 0
          ? [{ currency: r.currency as OfferCurrency, amountMinor: r.amount_minor }]
          : [];
      }),
    ),
  };
}

/** lava's checkout language follows the saved EN/RU choice. */
export function buyerLanguage(lang: SurfaceLang): "RU" | "EN" {
  return lang === "ru" ? "RU" : "EN";
}
