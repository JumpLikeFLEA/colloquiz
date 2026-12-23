/**
 * Studio's Sales page (PAY-007, docs/decisions/0319), the pure part: the order row and its
 * status label, the price list's rows, and reading the price editor's form. The reads and the
 * write are 134's admin functions, called in salesServer.ts (PAY-010, docs/decisions/0329);
 * which offer rows a save retires and adds is decided there, in SQL, in one transaction, and
 * every rule about what an order may become stays in SQL (131).
 */

import { OFFER_CURRENCIES, type OfferCurrency } from "./checkout";

export const ORDER_STATUSES = [
  "created",
  "pending",
  "paid",
  "failed",
  "cancelled",
  "refunded",
  "partially_refunded",
  "charged_back",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

const STATUS_LABEL: Record<OrderStatus, string> = {
  created: "Started",
  pending: "Awaiting payment",
  paid: "Paid",
  failed: "Failed",
  cancelled: "Cancelled",
  refunded: "Refunded",
  partially_refunded: "Partly refunded",
  charged_back: "Chargeback",
};

/** The pill's look: paid is brand, a reversal is destructive, the rest muted. */
export type StatusTone = "paid" | "reversed" | "open" | "closed";

export function statusLabel(status: string): string {
  return STATUS_LABEL[status as OrderStatus] ?? status;
}

export function statusTone(status: string): StatusTone {
  switch (status) {
    case "paid":
    case "partially_refunded":
      return "paid";
    case "refunded":
    case "charged_back":
      return "reversed";
    case "created":
    case "pending":
      return "open";
    default:
      return "closed";
  }
}

/** One row of admin_sales_list (134). */
export type SalesOrderRow = {
  id: string;
  status: string;
  currency: string;
  amount_minor: number;
  reversed_minor: number;
  created_at: string;
  paid_at: string | null;
  reversed_at: string | null;
  receipt_email: string | null;
  lava_invoice_id: string | null;
  held_reversal_kind: string | null;
  held_reversal_amount_minor: number | null;
  held_reversal_at: string | null;
  user_id: string | null;
  course_title: string | null;
  course_slug: string | null;
  buyer_name: string | null;
};

export type SalesOrder = {
  id: string;
  status: string;
  currency: OfferCurrency;
  amountMinor: number;
  reversedMinor: number;
  createdAt: string;
  paidAt: string | null;
  reversedAt: string | null;
  courseTitle: string;
  /** The name on the account, else the receipt email; "Deleted account" once both are gone. */
  buyer: string;
  /** The receipt email, when it is not already the buyer label. */
  buyerEmail: string | null;
  /** For a link to the learner's Studio page; null once the account is deleted. */
  buyerId: string | null;
  /** The receipt email as stored, for the order's detail; null when there is none. */
  receiptEmail: string | null;
  lavaInvoiceId: string | null;
  /** A refund or chargeback lava reported before the payment was confirmed (131), still waiting. */
  held: { kind: string; amountMinor: number | null; at: string | null } | null;
};

export function toSalesOrder(r: SalesOrderRow): SalesOrder {
  const name = r.buyer_name?.trim() || null;
  const email = r.receipt_email?.trim() || null;
  return {
    id: r.id,
    status: r.status,
    currency: r.currency === "USD" ? "USD" : "EUR",
    amountMinor: r.amount_minor,
    reversedMinor: r.reversed_minor,
    createdAt: r.created_at,
    paidAt: r.paid_at,
    reversedAt: r.reversed_at,
    courseTitle: r.course_title ?? "Unknown course",
    buyer: r.user_id === null && !email ? "Deleted account" : (name ?? email ?? "Unnamed account"),
    buyerEmail: name && email ? email : null,
    buyerId: r.user_id,
    receiptEmail: email,
    lavaInvoiceId: r.lava_invoice_id,
    held: r.held_reversal_kind
      ? { kind: r.held_reversal_kind, amountMinor: r.held_reversal_amount_minor, at: r.held_reversal_at }
      : null,
  };
}

const HELD_LABEL: Record<string, string> = {
  refund_full: "Full refund",
  refund_partial: "Partial refund",
  chargeback: "Chargeback",
};

/** A held reversal's kind in words (131's held_reversal_kind). */
export function heldLabel(kind: string): string {
  return HELD_LABEL[kind] ?? kind;
}

/** Paid money by currency, net of refunds; orders still paid or partly refunded only. */
export function salesTotals(
  orders: readonly Pick<SalesOrder, "status" | "currency" | "amountMinor" | "reversedMinor">[],
): { currency: OfferCurrency; amountMinor: number; count: number }[] {
  return OFFER_CURRENCIES.map((currency) => {
    const kept = orders.filter((o) => o.currency === currency && statusTone(o.status) === "paid");
    return {
      currency,
      amountMinor: kept.reduce((s, o) => s + o.amountMinor - o.reversedMinor, 0),
      count: kept.length,
    };
  }).filter((t) => t.count > 0);
}

// ── The price editor ────────────────────────────────────────────────────────

/** €10,000 in cents: far above any course price, so a typo of extra zeros is refused. */
export const MAX_PRICE_MINOR = 1_000_000;

/** "19", "19.5", "19,50", "€19" -> 1900, 1950, 1950, 1900; null for anything else or 0. */
export function parsePriceInput(raw: string): number | null {
  const s = raw.trim().replace(/^[€$]\s*/, "").replace(",", ".");
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(s)) return null;
  const [whole, frac = ""] = s.split(".");
  const minor = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return minor > 0 && minor <= MAX_PRICE_MINOR ? minor : null;
}

/** A price in minor units as the editor shows it: "19" or "19.50". */
export function priceInputValue(amountMinor: number): string {
  return amountMinor % 100 === 0 ? String(amountMinor / 100) : (amountMinor / 100).toFixed(2);
}

export type ActiveOffer = { id: string; currency: OfferCurrency; amountMinor: number; lavaOfferId: string };

/** A self-paced course with its active offers, as the price editor shows it. */
export type PricedCourse = { id: string; title: string; published: boolean; offers: ActiveOffer[] };

/** One row of admin_course_offers_list (134): one per active offer, or one with NULL offer columns. */
export type CourseOfferRow = {
  course_id: string;
  title: string;
  status: string;
  offer_id: string | null;
  currency: string | null;
  amount_minor: number | null;
  lava_offer_id: string | null;
};

/** Groups the offer rows by course, keeping the order SQL returned (by title). */
export function toPricedCourses(rows: readonly CourseOfferRow[]): PricedCourse[] {
  const byId = new Map<string, PricedCourse>();
  for (const r of rows) {
    let c = byId.get(r.course_id);
    if (!c) {
      c = { id: r.course_id, title: r.title, published: r.status === "published", offers: [] };
      byId.set(r.course_id, c);
    }
    if (r.offer_id && r.amount_minor !== null && r.lava_offer_id && (r.currency === "EUR" || r.currency === "USD")) {
      c.offers.push({ id: r.offer_id, currency: r.currency, amountMinor: r.amount_minor, lavaOfferId: r.lava_offer_id });
    }
  }
  return [...byId.values()];
}

/** What the admin asked for: lava's offer id, and a price per currency (null = not sold in it). */
export type OfferRequest = { lavaOfferId: string; prices: Record<OfferCurrency, number | null> };

export type OfferRequestError = "invalid_offer_id" | "invalid_price" | "no_price" | "invalid_request";

/**
 * The offer fields of a price save, shared by the course and the bundle editors: lava's offer id
 * and a price per currency as the admin typed them ("" = not sold in that currency).
 */
export function parseOfferFields(b: Record<string, unknown>): { ok: true; request: OfferRequest } | { ok: false; error: OfferRequestError } {
  const lavaOfferId = typeof b.lavaOfferId === "string" ? b.lavaOfferId.trim() : "";
  if (lavaOfferId.length === 0 || lavaOfferId.length > 200 || /\s/.test(lavaOfferId)) {
    return { ok: false, error: "invalid_offer_id" };
  }
  const prices = {} as Record<OfferCurrency, number | null>;
  for (const c of OFFER_CURRENCIES) {
    const raw = b[c];
    if (raw === undefined || raw === null || (typeof raw === "string" && raw.trim() === "")) {
      prices[c] = null;
      continue;
    }
    if (typeof raw !== "string") return { ok: false, error: "invalid_price" };
    const minor = parsePriceInput(raw);
    if (minor === null) return { ok: false, error: "invalid_price" };
    prices[c] = minor;
  }
  if (OFFER_CURRENCIES.every((c) => prices[c] === null)) return { ok: false, error: "no_price" };
  return { ok: true, request: { lavaOfferId, prices } };
}

/**
 * The JSON body of POST /api/studio/course-offers: { courseId, lavaOfferId, EUR, USD }, prices as
 * the admin typed them ("" = not sold in that currency). `stop: true` takes the course off sale.
 */
export function parseOfferRequest(body: unknown):
  | { ok: true; courseId: string; request: OfferRequest | null }
  | { ok: false; error: OfferRequestError } {
  if (!body || typeof body !== "object") return { ok: false, error: "invalid_request" };
  const b = body as Record<string, unknown>;
  if (typeof b.courseId !== "string" || b.courseId.length === 0) return { ok: false, error: "invalid_request" };
  if (b.stop === true) return { ok: true, courseId: b.courseId, request: null };
  const fields = parseOfferFields(b);
  return fields.ok ? { ok: true, courseId: b.courseId, request: fields.request } : fields;
}

export const OFFER_ERROR_MESSAGES: Record<OfferRequestError | "forbidden" | "not_found" | "cohort_course" | "failed", string> = {
  invalid_request: "Invalid request.",
  invalid_offer_id: "Paste the offer id from lava's cabinet, without spaces.",
  invalid_price: "Write a price like 19 or 19.50, up to 10,000.",
  no_price: "Give a price in at least one currency, or take the course off sale.",
  forbidden: "Only an admin can set prices.",
  not_found: "No such course.",
  cohort_course: "Cohort courses are sold through runs and invites, not here.",
  failed: "Could not save the price.",
};
