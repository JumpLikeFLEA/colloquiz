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

/** The order id a return URL may carry: a UUID, nothing else reaches a query. */
export const ORDER_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The buy page's error codes, carried back in `?error=`. Anything else shows nothing. */
export const CHECKOUT_ERRORS = ["invalid_currency", "invalid_email", "no_consent", "no_offer", "unavailable"] as const;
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
  | { ok: true; courseSlug: string; currency: OfferCurrency; email: string }
  | { ok: false; courseSlug: string | null; error: CheckoutError };

/**
 * The buy form's fields: `course` (the slug), `currency`, `email`, `consent` (the checkbox,
 * sent only when ticked). The consent is required of every buyer (0317 Decision 1).
 */
export function parseCheckoutForm(form: FormLike): CheckoutForm {
  const str = (name: string) => {
    const v = form.get(name);
    return typeof v === "string" ? v : "";
  };
  const slug = str("course").trim();
  const courseSlug = /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) && slug.length <= 200 ? slug : null;
  if (!courseSlug) return { ok: false, courseSlug: null, error: "no_offer" };
  const currency = str("currency");
  if (currency !== "EUR" && currency !== "USD") return { ok: false, courseSlug, error: "invalid_currency" };
  const email = str("email").trim();
  if (!isReceiptEmail(email)) return { ok: false, courseSlug, error: "invalid_email" };
  if (str("consent") !== "yes") return { ok: false, courseSlug, error: "no_consent" };
  return { ok: true, courseSlug, currency, email };
}

/**
 * A form POST is accepted only from our own pages. The session cookie is SameSite=Lax, so a
 * cross-site POST arrives signed out anyway; this refuses it before anything else happens.
 * A browser that sends no Origin (none of the engines we test) is let through to that check.
 */
export function isSameOriginPost(originHeader: string | null, requestOrigin: string): boolean {
  return originHeader === null || originHeader === requestOrigin;
}

/** `create_payment_order` (131)'s answer, as the route acts on it. */
export type OrderOutcome =
  | { kind: "created"; orderId: string; lavaOfferId: string; currency: OfferCurrency }
  | { kind: "has_access" }
  | { kind: "pending"; orderId: string }
  | { kind: "no_offer" }
  | { kind: "invalid_email" }
  | { kind: "invalid_currency" }
  | { kind: "unavailable" };

export function readOrderOutcome(raw: unknown): OrderOutcome {
  const o = raw !== null && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  if (o.ok === true) {
    const orderId = typeof o.order_id === "string" ? o.order_id : "";
    const lavaOfferId = typeof o.lava_offer_id === "string" ? o.lava_offer_id : "";
    const currency = o.currency === "EUR" || o.currency === "USD" ? o.currency : null;
    return orderId && lavaOfferId && currency ? { kind: "created", orderId, lavaOfferId, currency } : { kind: "unavailable" };
  }
  switch (o.error) {
    case "has_access":
      return { kind: "has_access" };
    case "order_pending":
      return typeof o.order_id === "string" ? { kind: "pending", orderId: o.order_id } : { kind: "unavailable" };
    case "no_offer":
    case "course_not_found":
      return { kind: "no_offer" };
    case "invalid_email":
      return { kind: "invalid_email" };
    case "invalid_currency":
      return { kind: "invalid_currency" };
    default:
      return { kind: "unavailable" };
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

/** lava's checkout language follows the saved EN/RU choice. */
export function buyerLanguage(lang: SurfaceLang): "RU" | "EN" {
  return lang === "ru" ? "RU" : "EN";
}
