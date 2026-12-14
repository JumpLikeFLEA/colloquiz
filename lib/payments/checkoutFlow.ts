/**
 * The checkout route's steps over injected I/O (PAY-006, docs/decisions/0317), the
 * handleDelivery.ts pattern: the route wires migration 131's functions and lava's client
 * (checkoutDeps.ts), tests wire fakes. The answer is always a path to send the browser to with
 * a 303: lava's payment page, the return page, or the buy page with an error code.
 *
 *   1. create_payment_order. has_access -> the course; order_pending -> that order's return page
 *      (one pending order per user and course, 0315 Decision 4); a refusal -> back with its code.
 *   2. POST /api/v3/invoice with the return URL carrying our order id.
 *   3. attach_lava_invoice, BEFORE the buyer leaves, so every webhook finds the order.
 *   4. 303 to lava's paymentUrl.
 *
 * If step 2 or 3 fails the order is closed as `cancelled` (close_payment_order) so it blocks
 * nothing, and the buyer goes back to the buy page with `unavailable`. An invoice lava made but
 * we failed to attach is never shown to the buyer, so it cannot be paid through us.
 */

import type { CreateInvoiceResult, InvoiceRequest } from "./lava/client";
import { buildInvoiceRequest } from "./lava/client";
import { buyPath, purchasePath, readOrderOutcome, type CheckoutError, type OfferCurrency } from "./checkout";

export type CheckoutDeps = {
  findCourseId: (courseSlug: string) => Promise<string | null>;
  createOrder: (p: { userId: string; courseId: string; currency: OfferCurrency; email: string }) => Promise<unknown>;
  createInvoice: (body: InvoiceRequest) => Promise<CreateInvoiceResult>;
  attachInvoice: (orderId: string, invoiceId: string) => Promise<{ ok: boolean }>;
  closeOrder: (orderId: string) => Promise<void>;
  log: (code: string) => void;
};

export type CheckoutInput = {
  userId: string;
  courseSlug: string;
  currency: OfferCurrency;
  email: string;
  buyerLanguage: "RU" | "EN";
  /** Our origin, for the absolute return URL lava sends the buyer back to. */
  origin: string;
};

/** Absolute URL for lava, or a same-origin path for us. */
export type CheckoutRedirect = { to: string; external: boolean };

const back = (courseSlug: string, error: CheckoutError): CheckoutRedirect => ({
  to: `${buyPath(courseSlug)}?${new URLSearchParams({ error }).toString()}`,
  external: false,
});

export async function runCheckout(input: CheckoutInput, deps: CheckoutDeps): Promise<CheckoutRedirect> {
  const { courseSlug } = input;
  let courseId: string | null;
  try {
    courseId = await deps.findCourseId(courseSlug);
  } catch {
    deps.log("course_read_failed");
    return back(courseSlug, "unavailable");
  }
  if (!courseId) return back(courseSlug, "no_offer");

  let raw: unknown;
  try {
    raw = await deps.createOrder({ userId: input.userId, courseId, currency: input.currency, email: input.email });
  } catch {
    deps.log("create_order_failed");
    return back(courseSlug, "unavailable");
  }
  const order = readOrderOutcome(raw);
  switch (order.kind) {
    case "has_access":
      return { to: `/courses/${encodeURIComponent(courseSlug)}`, external: false };
    case "pending":
      return { to: purchasePath(courseSlug, order.orderId), external: false };
    case "created":
      break;
    default:
      deps.log(`order_${order.kind}`);
      return back(courseSlug, order.kind);
  }

  const invoice = await deps.createInvoice(
    buildInvoiceRequest({
      email: input.email,
      offerId: order.lavaOfferId,
      currency: order.currency,
      returnUrl: `${input.origin}${purchasePath(courseSlug, order.orderId)}`,
      buyerLanguage: input.buyerLanguage,
    }),
  );
  if (invoice.kind !== "ok") {
    deps.log(`invoice_${invoice.reason}`);
    await closeQuietly(order.orderId, deps);
    return back(courseSlug, "unavailable");
  }

  let attached = false;
  try {
    attached = (await deps.attachInvoice(order.orderId, invoice.invoiceId)).ok;
  } catch {
    attached = false;
  }
  if (!attached) {
    deps.log("attach_failed");
    await closeQuietly(order.orderId, deps);
    return back(courseSlug, "unavailable");
  }

  deps.log("redirect_to_lava");
  return { to: invoice.paymentUrl, external: true };
}

async function closeQuietly(orderId: string, deps: CheckoutDeps): Promise<void> {
  try {
    await deps.closeOrder(orderId);
  } catch {
    // Still `created`: the next create_payment_order cancels it (131), so it blocks nothing.
    deps.log("close_failed");
  }
}
