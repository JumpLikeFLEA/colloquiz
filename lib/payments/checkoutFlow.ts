/**
 * The checkout route's steps over injected I/O (PAY-006, docs/decisions/0317), the
 * handleDelivery.ts pattern: the route wires migration 131's and 145's functions and lava's
 * client (checkoutDeps.ts), tests wire fakes. The answer is always a path to send the browser to
 * with a 303: lava's payment page, the return page, or the buy page with an error code.
 *
 * It sells a course or a bundle (PAY-011, docs/decisions/0355); the steps are the same:
 *   1. create_payment_order / create_bundle_payment_order. has_access -> the course (a bundle:
 *      its buy page, which says every course is open); order_pending -> that order's return
 *      page (one pending order per user and product, 0315 Decision 4); other_order_pending ->
 *      back with its code (another open checkout would open one of the same courses, 0355
 *      Decision 8); a refusal -> back with its code.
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
import {
  productBuyPath,
  productPurchasePath,
  readOrderOutcome,
  type CheckoutError,
  type CheckoutProduct,
  type OfferCurrency,
} from "./checkout";

export type CheckoutDeps = {
  /** The course's or bundle's id by slug; null when there is none to sell. */
  findProductId: (product: CheckoutProduct) => Promise<string | null>;
  createOrder: (p: {
    userId: string;
    product: { kind: CheckoutProduct["kind"]; id: string };
    currency: OfferCurrency;
    email: string;
  }) => Promise<unknown>;
  createInvoice: (body: InvoiceRequest) => Promise<CreateInvoiceResult>;
  attachInvoice: (orderId: string, invoiceId: string) => Promise<{ ok: boolean }>;
  closeOrder: (orderId: string) => Promise<void>;
  log: (code: string) => void;
};

export type CheckoutInput = {
  userId: string;
  product: CheckoutProduct;
  currency: OfferCurrency;
  email: string;
  buyerLanguage: "RU" | "EN";
  /** Our origin, for the absolute return URL lava sends the buyer back to. */
  origin: string;
};

/** Absolute URL for lava, or a same-origin path for us. */
export type CheckoutRedirect = { to: string; external: boolean };

const back = (product: CheckoutProduct, error: CheckoutError): CheckoutRedirect => ({
  to: `${productBuyPath(product)}?${new URLSearchParams({ error }).toString()}`,
  external: false,
});

export async function runCheckout(input: CheckoutInput, deps: CheckoutDeps): Promise<CheckoutRedirect> {
  const { product } = input;
  let productId: string | null;
  try {
    productId = await deps.findProductId(product);
  } catch {
    deps.log(`${product.kind}_read_failed`);
    return back(product, "unavailable");
  }
  if (!productId) return back(product, "no_offer");

  let raw: unknown;
  try {
    raw = await deps.createOrder({
      userId: input.userId,
      product: { kind: product.kind, id: productId },
      currency: input.currency,
      email: input.email,
    });
  } catch {
    deps.log("create_order_failed");
    return back(product, "unavailable");
  }
  const order = readOrderOutcome(raw);
  switch (order.kind) {
    case "has_access":
      return {
        to: product.kind === "bundle" ? productBuyPath(product) : `/courses/${encodeURIComponent(product.slug)}`,
        external: false,
      };
    case "pending":
      return { to: productPurchasePath(product, order.orderId), external: false };
    case "other_pending":
      deps.log("order_other_pending");
      return back(product, "other_order_pending");
    case "created":
      break;
    case "unavailable":
      // The refusal's own code in the log (PAY-013), never only `order_unavailable`.
      deps.log(`order_unavailable:${order.reason}`);
      return back(product, "unavailable");
    default:
      deps.log(`order_${order.kind}`);
      return back(product, order.kind);
  }

  const invoice = await deps.createInvoice(
    buildInvoiceRequest({
      email: input.email,
      offerId: order.lavaOfferId,
      currency: order.currency,
      returnUrl: `${input.origin}${productPurchasePath(product, order.orderId)}`,
      buyerLanguage: input.buyerLanguage,
    }),
  );
  if (invoice.kind !== "ok") {
    deps.log(`invoice_${invoice.reason}`);
    await closeQuietly(order.orderId, deps);
    return back(product, "unavailable");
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
    return back(product, "unavailable");
  }

  deps.log("redirect_to_lava");
  return { to: invoice.paymentUrl, external: true };
}

async function closeQuietly(orderId: string, deps: CheckoutDeps): Promise<void> {
  try {
    await deps.closeOrder(orderId);
  } catch {
    // Still `created`: the next create order call cancels it (131, 145), so it blocks nothing.
    deps.log("close_failed");
  }
}
