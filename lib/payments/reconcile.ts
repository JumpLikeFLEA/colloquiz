/**
 * The daily lava reconcile (PAY-007, docs/decisions/0319), over injected I/O. The cron route
 * (app/api/cron/lava-reconcile) wires the real deps (reconcileDeps.ts); tests wire fakes.
 *
 * A lost webhook must only delay access, never lose it (lava plan, "Webhook handling"). So once
 * a day every order still `pending` an hour after it was made, and every order paid in the last
 * 7 days, is read back from lava (GET /api/v2/invoices/{id}, client.ts), and:
 *
 *  - pending, lava says COMPLETED: record_lava_payment with lava's own amount and currency, the
 *    webhook's path (handleDelivery.ts); SQL compares them with the order (131), so a wrong
 *    amount opens nothing and is logged as a mismatch.
 *  - pending, lava says FAILED: close_payment_order(failed), as payment.failed would.
 *  - pending, lava says NEW, or does not know the invoice, a day after the order was made: the
 *    buyer never paid; close_payment_order(cancelled), so they can start a new checkout (0317
 *    Decision 2 leaves that to this run). 131 still lets money that arrives later make it paid.
 *  - pending, IN_PROGRESS (or NEW within the day): left as it is.
 *  - paid: nothing is written. Anything but COMPLETED at the order's amount and currency is
 *    logged as a mismatch for a person to look at; the run never revokes access on its own.
 *
 * Every SQL function here is idempotent, so a second run, or a run racing a webhook, changes
 * nothing. `log` gets a fixed outcome code and our order id, never lava's body or the email.
 */

import type { ReadInvoiceResult } from "./lava/client";
import type { RpcResult } from "./lava/handleDelivery";

/** Orders this old are read back; younger pending ones are the webhook's to settle. */
export const PENDING_MIN_AGE_MS = 60 * 60 * 1000;
/** Paid orders this recent are checked against lava. */
export const PAID_LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000;
/** A pending order whose invoice lava still calls NEW (or does not know) after this is closed. */
export const PENDING_EXPIRY_MS = 24 * 60 * 60 * 1000;
/** At most this many orders per run, oldest first; the rest wait for the next day. */
export const RECONCILE_MAX_ORDERS = 100;
/** Read-backs in flight at once. */
export const RECONCILE_CONCURRENCY = 4;

export type ReconcileOrder = {
  id: string;
  status: "pending" | "paid";
  invoiceId: string | null;
  amountMinor: number;
  currency: string;
  createdAt: string;
};

export type ReconcileDeps = {
  /** Pending orders made before `pendingBefore` (oldest first), then orders paid since `paidSince`; at most `limit`. */
  listOrders: (q: { pendingBefore: Date; paidSince: Date; limit: number }) => Promise<ReconcileOrder[]>;
  readInvoice: (invoiceId: string) => Promise<ReadInvoiceResult>;
  recordPayment: (p: { invoiceId: string; contractId: string; amountMinor: number; currency: string }) => Promise<RpcResult>;
  closeOrder: (orderId: string, status: "failed" | "cancelled") => Promise<RpcResult>;
  log: (code: string, orderId: string) => void;
};

/**
 * One order's result. `applied`, `failed` and `expired` changed the order; `already`, `match`
 * and `waiting` changed nothing; `mismatch:*` changed nothing and needs a person;
 * `unavailable:*` and `error` are retried tomorrow.
 */
export type ReconcileOutcome = string;

export type ReconcileSummary = {
  checked: number;
  applied: number;
  closed: number;
  unchanged: number;
  mismatches: number;
  unavailable: number;
  /** More orders qualified than one run takes. */
  capped: boolean;
  outcomes: { orderId: string; outcome: ReconcileOutcome }[];
};

export async function reconcileOrder(order: ReconcileOrder, deps: ReconcileDeps, now: Date): Promise<ReconcileOutcome> {
  if (!order.invoiceId) return "mismatch:no_invoice";
  const read = await deps.readInvoice(order.invoiceId);
  if (read.kind === "unavailable") return `unavailable:${read.reason}`;

  const expired = now.getTime() - Date.parse(order.createdAt) >= PENDING_EXPIRY_MS;

  if (order.status === "paid") {
    if (read.kind === "not_found") return "mismatch:paid_not_found";
    const inv = read.invoice;
    if (inv.id !== order.invoiceId) return "mismatch:id";
    if (inv.status !== "COMPLETED") return `mismatch:paid_${inv.status.toLowerCase()}`;
    if (inv.amountMinor !== order.amountMinor || inv.currency !== order.currency) return "mismatch:paid_amount";
    return "match";
  }

  if (read.kind === "not_found") {
    return expired ? closed(await deps.closeOrder(order.id, "cancelled"), "expired") : "waiting";
  }
  const inv = read.invoice;
  if (inv.id !== order.invoiceId) return "mismatch:id";
  switch (inv.status) {
    case "FAILED":
      return closed(await deps.closeOrder(order.id, "failed"), "failed");
    case "NEW":
      return expired ? closed(await deps.closeOrder(order.id, "cancelled"), "expired") : "waiting";
    case "IN_PROGRESS":
      return "waiting";
    case "COMPLETED": {
      if (inv.amountMinor === null || inv.currency === null) return "mismatch:unreadable";
      const r = await deps.recordPayment({
        invoiceId: order.invoiceId,
        contractId: order.invoiceId,
        amountMinor: inv.amountMinor,
        currency: inv.currency,
      });
      if (!r.ok) return r.error === "amount_mismatch" ? "mismatch:amount" : `mismatch:${r.error ?? "refused"}`;
      return r.already ? "already" : "applied";
    }
  }
}

function closed(r: RpcResult, outcome: string): ReconcileOutcome {
  if (!r.ok) return `mismatch:${r.error ?? "refused"}`;
  return r.already ? "already" : outcome;
}

export async function reconcile(deps: ReconcileDeps, now: Date): Promise<ReconcileSummary> {
  const listed = await deps.listOrders({
    pendingBefore: new Date(now.getTime() - PENDING_MIN_AGE_MS),
    paidSince: new Date(now.getTime() - PAID_LOOKBACK_MS),
    limit: RECONCILE_MAX_ORDERS + 1,
  });
  const capped = listed.length > RECONCILE_MAX_ORDERS;
  const orders = listed.slice(0, RECONCILE_MAX_ORDERS);

  const outcomes: ReconcileSummary["outcomes"] = [];
  for (let i = 0; i < orders.length; i += RECONCILE_CONCURRENCY) {
    const batch = orders.slice(i, i + RECONCILE_CONCURRENCY);
    const results = await Promise.all(
      batch.map(async (o) => {
        let outcome: ReconcileOutcome;
        try {
          outcome = await reconcileOrder(o, deps, now);
        } catch {
          outcome = "error";
        }
        deps.log(outcome, o.id);
        return { orderId: o.id, outcome };
      }),
    );
    outcomes.push(...results);
  }

  const count = (pred: (o: string) => boolean) => outcomes.filter((o) => pred(o.outcome)).length;
  return {
    checked: outcomes.length,
    applied: count((o) => o === "applied"),
    closed: count((o) => o === "failed" || o === "expired"),
    unchanged: count((o) => o === "already" || o === "match" || o === "waiting"),
    mismatches: count((o) => o.startsWith("mismatch:")),
    unavailable: count((o) => o.startsWith("unavailable:") || o === "error"),
    capped,
    outcomes,
  };
}
