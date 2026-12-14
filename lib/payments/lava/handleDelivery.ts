/**
 * One lava webhook delivery, end to end, over injected I/O (PAY-005, docs/decisions/0316). The
 * route (app/api/payments/lava/webhook/route.ts) wires the real deps; tests wire fakes.
 *
 * The webhook never opens a course on its own word (lava plan, "Webhook handling in detail"):
 * 1. The shared secret is checked first. A forged delivery gets 401 and nothing is stored.
 * 2. The delivery is stored with its dedupe key (webhook.ts). A duplicate of one already
 *    processed answers 200 and changes nothing. A duplicate of one stored but NOT processed
 *    (the first attempt failed half-way) is processed again: the SQL functions are idempotent,
 *    and treating it as done would lose the payment until the reconcile (PAY-007).
 * 3. payment.success: the invoice is read back from lava, and record_lava_payment is called
 *    only with lava's own status, amount and currency. SQL compares them with the order (131).
 * 4. refund.success / chargeback.initiated: record_lava_reversal (a reversal before its payment
 *    is held in SQL and applied when the payment lands, 0315 Decision 7). payment.failed:
 *    close_payment_order(failed). Anything else is stored and ignored.
 *
 * Status codes: 2xx tells lava the delivery is done; anything else makes it retry (up to 19
 * more times over about 6 hours, OpenAPI 1.23.8). So a permanent outcome (a mismatch, an
 * unknown order, an ignored event) is 200 with the outcome stored, and a transient one (lava's
 * API or our database unreachable, an invoice not yet paid) is 503 with the delivery left
 * unprocessed for the retry.
 *
 * Nothing from the payload or the headers is logged: payloads carry the buyer's email, headers
 * the secret. `log` receives fixed outcome codes only.
 */

import type { InvoiceReadback, ReadInvoiceResult } from "./client";
import { isAuthorizedDelivery, parseDelivery, type ReversalKind } from "./webhook";

/** What the SQL functions of migration 131 return: {ok:true, ...} or {ok:false, error}. */
export type RpcResult = {
  ok: boolean;
  error?: string;
  already?: boolean;
  held?: boolean;
  held_applied?: boolean;
  order_id?: string;
  status?: string;
};

export type DeliveryDeps = {
  /** LAVA_WEBHOOK_SECRET. */
  secret: string | undefined;
  /** Insert into payment_events; on a dedupe-key conflict, the existing row. */
  storeEvent: (e: {
    dedupeKey: string;
    eventType: string;
    payload: unknown;
  }) => Promise<{ id: string; duplicate: boolean; processed: boolean }>;
  /** Set outcome and order_id; processed_at only when `processed`. */
  finishEvent: (id: string, r: { outcome: string; orderId: string | null; processed: boolean }) => Promise<void>;
  readInvoice: (invoiceId: string) => Promise<ReadInvoiceResult>;
  /** payment_orders.id for lava_invoice_id, or null. */
  findOrderByInvoice: (invoiceId: string) => Promise<string | null>;
  recordPayment: (p: { invoiceId: string; contractId: string; amountMinor: number; currency: string }) => Promise<RpcResult>;
  recordReversal: (p: { ref: string; kind: ReversalKind; amountMinor: number | null }) => Promise<RpcResult>;
  closeOrder: (orderId: string, status: "failed") => Promise<RpcResult>;
  log: (code: string) => void;
};

export type DeliveryRequest = {
  apiKey: string | null;
  authorization: string | null;
  rawBody: string;
};

export type DeliveryResponse = { status: 200 | 400 | 401 | 503; outcome: string };

type Outcome = { outcome: string; orderId: string | null; processed: boolean };

export async function handleDelivery(req: DeliveryRequest, deps: DeliveryDeps): Promise<DeliveryResponse> {
  if (!isAuthorizedDelivery({ apiKey: req.apiKey, authorization: req.authorization }, deps.secret)) {
    return { status: 401, outcome: "unauthorized" };
  }

  let body: unknown;
  try {
    body = JSON.parse(req.rawBody);
  } catch {
    deps.log("bad_json");
    return { status: 400, outcome: "bad_json" };
  }
  const delivery = parseDelivery(body, req.rawBody);

  let stored: { id: string; duplicate: boolean; processed: boolean };
  try {
    stored = await deps.storeEvent({ dedupeKey: delivery.dedupeKey, eventType: delivery.eventType, payload: body });
  } catch {
    deps.log("store_failed");
    return { status: 503, outcome: "store_failed" };
  }
  if (stored.duplicate && stored.processed) {
    return { status: 200, outcome: "duplicate" };
  }

  let result: Outcome;
  try {
    result = await act(delivery.event, deps);
  } catch {
    deps.log(`${delivery.eventType}:error`);
    return { status: 503, outcome: "error" };
  }

  try {
    await deps.finishEvent(stored.id, result);
  } catch {
    // The effect is done and idempotent; a retry re-applies it and records the outcome.
    deps.log("finish_failed");
    return { status: 503, outcome: "finish_failed" };
  }
  deps.log(`${delivery.eventType}:${result.outcome}`);
  return { status: result.processed ? 200 : 503, outcome: result.outcome };
}

async function act(event: ReturnType<typeof parseDelivery>["event"], deps: DeliveryDeps): Promise<Outcome> {
  switch (event.kind) {
    case "ignored":
      return { outcome: "ignored", orderId: null, processed: true };
    case "invalid":
      return { outcome: `invalid:${event.reason}`, orderId: null, processed: true };
    case "payment_success":
      return paymentSuccess(event.contractId, deps);
    case "payment_failed": {
      const orderId = await deps.findOrderByInvoice(event.contractId);
      if (!orderId) return { outcome: "order_not_found", orderId: null, processed: true };
      const r = await deps.closeOrder(orderId, "failed");
      return { outcome: rpcOutcome(r, "failed"), orderId, processed: true };
    }
    case "reversal": {
      const r = await deps.recordReversal({ ref: event.parentInvoiceId, kind: event.reversalKind, amountMinor: event.amountMinor });
      return { outcome: rpcOutcome(r, r.held ? "held" : (r.status ?? "reversed")), orderId: r.order_id ?? null, processed: true };
    }
  }
}

async function paymentSuccess(contractId: string, deps: DeliveryDeps): Promise<Outcome> {
  const read = await deps.readInvoice(contractId);
  if (read.kind === "unavailable") {
    return { outcome: `readback_unavailable:${read.reason}`, orderId: null, processed: false };
  }
  if (read.kind === "not_found") {
    return { outcome: "readback_not_found", orderId: null, processed: true };
  }
  const inv: InvoiceReadback = read.invoice;
  if (inv.id !== contractId) {
    return { outcome: "readback_id_mismatch", orderId: null, processed: true };
  }
  if (inv.status === "FAILED") {
    return { outcome: "readback_failed", orderId: null, processed: true };
  }
  if (inv.status !== "COMPLETED") {
    // lava said paid but its API does not yet: let lava retry rather than drop it.
    return { outcome: `readback_unpaid:${inv.status}`, orderId: null, processed: false };
  }
  if (inv.amountMinor === null || inv.currency === null) {
    return { outcome: "readback_unreadable", orderId: null, processed: true };
  }
  const r = await deps.recordPayment({
    invoiceId: contractId,
    contractId,
    amountMinor: inv.amountMinor,
    currency: inv.currency,
  });
  return { outcome: rpcOutcome(r, r.status ?? "paid"), orderId: r.order_id ?? null, processed: true };
}

function rpcOutcome(r: RpcResult, okOutcome: string): string {
  if (!r.ok) return r.error ?? "rpc_refused";
  return r.already ? "already" : okOutcome;
}
