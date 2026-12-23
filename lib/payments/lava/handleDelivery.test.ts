import { describe, expect, it } from "vitest";
import type { ReadInvoiceResult } from "./client";
import {
  CHARGEBACK_INITIATED,
  INVOICE_READBACK_COMPLETED,
  PAYMENT_FAILED,
  PAYMENT_SUCCESS,
  REFUND_SUCCESS,
  SUBSCRIPTION_RECURRING_SUCCESS,
} from "./fixtures";
import { handleDelivery, type DeliveryDeps, type RpcResult } from "./handleDelivery";

const SECRET = "whsec-test";
const INVOICE = PAYMENT_SUCCESS.contractId;

type Order = {
  id: string;
  invoiceId: string;
  amountMinor: number;
  currency: string;
  status: string;
  held: string | null;
  entitled: boolean;
};

/**
 * In-memory stand-ins for payment_events and migration 131's functions, enough of their rules
 * (dedupe, amount check, held reversal, idempotence) to drive the handler. The SQL itself is
 * proven by supabase/verify/131_lava_payments.sql; this file proves the handler calls it right.
 */
function harness(opts: { readback?: ReadInvoiceResult | (() => ReadInvoiceResult); order?: Partial<Order> } = {}) {
  const events = new Map<string, { id: string; eventType: string; outcome: string | null; orderId: string | null; processed: boolean }>();
  const order: Order = {
    id: "order-1",
    invoiceId: INVOICE,
    amountMinor: 4025419,
    currency: "EUR",
    status: "pending",
    held: null,
    entitled: false,
    ...opts.order,
  };
  const calls: string[] = [];
  const logs: string[] = [];
  let seq = 0;

  const applyReversal = (kind: string) => {
    order.status = kind === "refund_partial" ? "partially_refunded" : kind === "chargeback" ? "charged_back" : "refunded";
    if (kind !== "refund_partial") order.entitled = false;
  };

  const deps: DeliveryDeps = {
    secret: SECRET,
    storeEvent: async ({ dedupeKey, eventType }) => {
      const hit = events.get(dedupeKey);
      if (hit) return { id: hit.id, duplicate: true, processed: hit.processed };
      const id = `ev-${++seq}`;
      events.set(dedupeKey, { id, eventType, outcome: null, orderId: null, processed: false });
      return { id, duplicate: false, processed: false };
    },
    finishEvent: async (id, r) => {
      for (const e of events.values()) if (e.id === id) Object.assign(e, r);
    },
    readInvoice: async (id) => {
      calls.push(`readInvoice:${id}`);
      const rb = opts.readback ?? { kind: "ok", invoice: { id, status: "COMPLETED", amountMinor: 4025419, currency: "EUR" } };
      return typeof rb === "function" ? rb() : rb;
    },
    findOrderByInvoice: async (inv) => (inv === order.invoiceId ? order.id : null),
    recordPayment: async (p): Promise<RpcResult> => {
      calls.push(`recordPayment:${p.amountMinor}:${p.currency}`);
      if (p.invoiceId !== order.invoiceId) return { ok: false, error: "order_not_found" };
      if (["paid", "refunded", "partially_refunded", "charged_back"].includes(order.status)) {
        return { ok: true, already: true, order_id: order.id, status: order.status };
      }
      if (p.amountMinor !== order.amountMinor || p.currency !== order.currency) {
        return { ok: false, error: "amount_mismatch", order_id: order.id };
      }
      order.status = "paid";
      order.entitled = true;
      if (order.held) {
        applyReversal(order.held);
        order.held = null;
        return { ok: true, order_id: order.id, status: order.status, held_applied: true };
      }
      return { ok: true, order_id: order.id, status: "paid" };
    },
    recordReversal: async (p): Promise<RpcResult> => {
      calls.push(`recordReversal:${p.kind}:${p.amountMinor}`);
      if (p.ref !== order.invoiceId) return { ok: false, error: "unknown_order" };
      if (["created", "pending", "failed", "cancelled"].includes(order.status)) {
        if (order.held) return { ok: true, already: true, order_id: order.id, held: true };
        order.held = p.kind;
        return { ok: true, order_id: order.id, held: true };
      }
      if (["refunded", "charged_back"].includes(order.status)) return { ok: true, already: true, order_id: order.id };
      applyReversal(p.kind);
      return { ok: true, order_id: order.id, status: order.status };
    },
    closeOrder: async (id, status): Promise<RpcResult> => {
      calls.push(`closeOrder:${status}`);
      if (order.status === status) return { ok: true, already: true };
      if (!["created", "pending"].includes(order.status)) return { ok: false, error: "bad_status" };
      order.status = status;
      return { ok: true };
    },
    log: (c) => logs.push(c),
  };

  const send = (body: unknown, headers: { apiKey?: string | null; authorization?: string | null } = { apiKey: SECRET }) =>
    handleDelivery(
      { apiKey: headers.apiKey ?? null, authorization: headers.authorization ?? null, rawBody: typeof body === "string" ? body : JSON.stringify(body) },
      deps,
    );

  return { deps, send, events, order, calls, logs };
}

// A refund on the order above: lava's example, pointed at our invoice.
const REFUND_FOR_ORDER = { ...REFUND_SUCCESS, data: { ...REFUND_SUCCESS.data, parent_invoice_id: INVOICE } };
const CHARGEBACK_FOR_ORDER = { ...CHARGEBACK_INITIATED, data: { ...CHARGEBACK_INITIATED.data, parent_invoice_id: INVOICE } };

describe("handleDelivery: forged deliveries", () => {
  it("a wrong or missing secret gets 401 and stores nothing; the right one is stored (positive control)", async () => {
    const h = harness();
    expect(await h.send(PAYMENT_SUCCESS, { apiKey: "wrong" })).toEqual({ status: 401, outcome: "unauthorized" });
    expect(await h.send(PAYMENT_SUCCESS, { apiKey: null })).toEqual({ status: 401, outcome: "unauthorized" });
    expect(await h.send(PAYMENT_SUCCESS, { authorization: "Basic d3Jvbmc6d3Jvbmc=" })).toEqual({ status: 401, outcome: "unauthorized" });
    expect(h.events.size).toBe(0);
    expect(h.calls).toEqual([]);
    expect(h.order.entitled).toBe(false);

    expect(await h.send(PAYMENT_SUCCESS)).toEqual({ status: 200, outcome: "paid" });
    expect(h.events.size).toBe(1);
    expect(h.order.entitled).toBe(true);
  });

  it("an unset secret refuses even a matching-looking empty key", async () => {
    const h = harness();
    h.deps.secret = undefined;
    expect((await h.send(PAYMENT_SUCCESS, { apiKey: "" })).status).toBe(401);
    expect(h.events.size).toBe(0);
  });

  it("an authorised body that is not JSON is 400 and stores nothing", async () => {
    const h = harness();
    expect(await h.send("not json{")).toEqual({ status: 400, outcome: "bad_json" });
    expect(h.events.size).toBe(0);
  });
});

describe("handleDelivery: duplicates", () => {
  it("a redelivery of a processed event answers 200 and changes nothing", async () => {
    const h = harness();
    await h.send(PAYMENT_SUCCESS);
    const callsAfterFirst = h.calls.length;
    expect(await h.send(PAYMENT_SUCCESS)).toEqual({ status: 200, outcome: "duplicate" });
    expect(h.calls.length).toBe(callsAfterFirst);
    expect(h.events.size).toBe(1);
    expect(h.order.status).toBe("paid");
  });

  it("a redelivery of an event stored but not processed is processed again", async () => {
    let n = 0;
    const h = harness({
      readback: () =>
        ++n === 1
          ? { kind: "unavailable", reason: "timeout" }
          : { kind: "ok", invoice: { id: INVOICE, status: "COMPLETED", amountMinor: 4025419, currency: "EUR" } },
    });
    expect(await h.send(PAYMENT_SUCCESS)).toEqual({ status: 503, outcome: "readback_unavailable:timeout" });
    expect(h.order.entitled).toBe(false);
    expect([...h.events.values()][0]).toMatchObject({ processed: false });

    expect(await h.send(PAYMENT_SUCCESS)).toEqual({ status: 200, outcome: "paid" });
    expect(h.order.entitled).toBe(true);
    expect(h.events.size).toBe(1);
    expect([...h.events.values()][0]).toMatchObject({ processed: true, outcome: "paid", orderId: "order-1" });
  });
});

describe("handleDelivery: payment.success is read back before anything opens", () => {
  it("reads the invoice back by contractId and records lava's amount and currency", async () => {
    const h = harness();
    expect(await h.send(PAYMENT_SUCCESS)).toEqual({ status: 200, outcome: "paid" });
    expect(h.calls).toEqual([`readInvoice:${INVOICE}`, "recordPayment:4025419:EUR"]);
  });

  it("uses the read-back amount, not the webhook's: a forged amount in the body cannot match the order", async () => {
    const h = harness({ readback: { kind: "ok", invoice: { id: INVOICE, status: "COMPLETED", amountMinor: 100, currency: "EUR" } } });
    expect(await h.send(PAYMENT_SUCCESS)).toEqual({ status: 200, outcome: "amount_mismatch" });
    expect(h.calls).toContain("recordPayment:100:EUR");
    expect(h.order).toMatchObject({ status: "pending", entitled: false });
  });

  it("a different currency opens nothing", async () => {
    const h = harness({ readback: { kind: "ok", invoice: { id: INVOICE, status: "COMPLETED", amountMinor: 4025419, currency: "USD" } } });
    expect(await h.send(PAYMENT_SUCCESS)).toEqual({ status: 200, outcome: "amount_mismatch" });
    expect(h.order.entitled).toBe(false);
  });

  it("an unpaid read-back opens nothing and asks lava to retry", async () => {
    for (const status of ["NEW", "IN_PROGRESS"] as const) {
      const h = harness({ readback: { kind: "ok", invoice: { id: INVOICE, status, amountMinor: 4025419, currency: "EUR" } } });
      expect(await h.send(PAYMENT_SUCCESS)).toEqual({ status: 503, outcome: `readback_unpaid:${status}` });
      expect(h.calls).not.toContain("recordPayment:4025419:EUR");
      expect(h.order.entitled).toBe(false);
    }
  });

  it("a FAILED, missing, mismatched or unreadable read-back opens nothing and is final", async () => {
    const cases: [ReadInvoiceResult, string][] = [
      [{ kind: "ok", invoice: { id: INVOICE, status: "FAILED", amountMinor: 4025419, currency: "EUR" } }, "readback_failed"],
      [{ kind: "not_found" }, "readback_not_found"],
      [{ kind: "ok", invoice: { id: "another", status: "COMPLETED", amountMinor: 4025419, currency: "EUR" } }, "readback_id_mismatch"],
      [{ kind: "ok", invoice: { id: INVOICE, status: "COMPLETED", amountMinor: null, currency: "EUR" } }, "readback_unreadable"],
    ];
    for (const [readback, outcome] of cases) {
      const h = harness({ readback });
      expect(await h.send(PAYMENT_SUCCESS)).toEqual({ status: 200, outcome });
      expect(h.calls.some((c) => c.startsWith("recordPayment"))).toBe(false);
      expect(h.order.entitled).toBe(false);
      expect([...h.events.values()][0]).toMatchObject({ processed: true, outcome });
    }
  });

  it("a bundle order's answer (145: 'opened', no course) is the same paid outcome; a repeat is 'already'", async () => {
    const h = harness();
    h.deps.recordPayment = async () => ({ ok: true, order_id: "o1", status: "paid", opened: 3 }) as RpcResult;
    expect(await h.send(PAYMENT_SUCCESS)).toEqual({ status: 200, outcome: "paid" });
    const again = harness();
    again.deps.recordPayment = async () => ({ ok: true, already: true, order_id: "o1", status: "paid" }) as RpcResult;
    expect(await again.send(PAYMENT_SUCCESS)).toEqual({ status: 200, outcome: "already" });
  });

  it("a payment for no order of ours (a manual sale on lava's product page) is stored and final", async () => {
    const h = harness({ order: { invoiceId: "someone-else" } });
    expect(await h.send(PAYMENT_SUCCESS)).toEqual({ status: 200, outcome: "order_not_found" });
    expect(h.events.size).toBe(1);
  });

  it("a database error while recording is a 503 with the event left for the retry", async () => {
    const h = harness();
    h.deps.recordPayment = async () => {
      throw new Error("db down");
    };
    expect(await h.send(PAYMENT_SUCCESS)).toEqual({ status: 503, outcome: "error" });
    expect([...h.events.values()][0]).toMatchObject({ processed: false });
  });

  it("a storage failure is a 503", async () => {
    const h = harness();
    h.deps.storeEvent = async () => {
      throw new Error("db down");
    };
    expect(await h.send(PAYMENT_SUCCESS)).toEqual({ status: 503, outcome: "store_failed" });
    expect(h.calls).toEqual([]);
  });
});

describe("handleDelivery: reversals and failures", () => {
  it("refund.success calls record_lava_reversal with refund_full and closes access", async () => {
    const h = harness();
    await h.send(PAYMENT_SUCCESS);
    expect(await h.send(REFUND_FOR_ORDER)).toEqual({ status: 200, outcome: "refunded" });
    expect(h.calls).toContain("recordReversal:refund_full:4025419");
    expect(h.order).toMatchObject({ status: "refunded", entitled: false });
  });

  it("chargeback.initiated calls record_lava_reversal with chargeback", async () => {
    const h = harness();
    await h.send(PAYMENT_SUCCESS);
    expect(await h.send(CHARGEBACK_FOR_ORDER)).toEqual({ status: 200, outcome: "charged_back" });
    expect(h.calls).toContain("recordReversal:chargeback:4025419");
    expect(h.order.entitled).toBe(false);
  });

  it("an out-of-order refund is stored, held, and applied once its payment lands", async () => {
    const h = harness();
    expect(await h.send(REFUND_FOR_ORDER)).toEqual({ status: 200, outcome: "held" });
    expect(h.order).toMatchObject({ status: "pending", held: "refund_full", entitled: false });
    expect(h.events.size).toBe(1);

    expect(await h.send(PAYMENT_SUCCESS)).toEqual({ status: 200, outcome: "refunded" });
    expect(h.order).toMatchObject({ status: "refunded", held: null, entitled: false });
    expect(h.events.size).toBe(2);
    // The refund's redelivery changes nothing.
    expect(await h.send(REFUND_FOR_ORDER)).toEqual({ status: 200, outcome: "duplicate" });
  });

  it("a reversal for no order of ours is stored and final", async () => {
    const h = harness();
    expect(await h.send(REFUND_SUCCESS)).toEqual({ status: 200, outcome: "unknown_order" });
    expect(h.events.size).toBe(1);
  });

  it("payment.failed marks the order failed, and a later payment still opens it", async () => {
    const h = harness();
    expect(await h.send(PAYMENT_FAILED)).toEqual({ status: 200, outcome: "failed" });
    expect(h.calls).toEqual(["closeOrder:failed"]);
    expect(h.order.status).toBe("failed");
    expect(await h.send(PAYMENT_SUCCESS)).toEqual({ status: 200, outcome: "paid" });
  });

  it("payment.failed for no order of ours is stored and final", async () => {
    const h = harness({ order: { invoiceId: "someone-else" } });
    expect(await h.send(PAYMENT_FAILED)).toEqual({ status: 200, outcome: "order_not_found" });
  });
});

describe("handleDelivery: unknown events", () => {
  it("a subscription event and an unknown one are stored and ignored, calling nothing", async () => {
    const h = harness();
    expect(await h.send(SUBSCRIPTION_RECURRING_SUCCESS)).toEqual({ status: 200, outcome: "ignored" });
    expect(await h.send({ eventType: "payout.created", id: 1 })).toEqual({ status: 200, outcome: "ignored" });
    expect(h.events.size).toBe(2);
    expect(h.calls).toEqual([]);
  });

  it("an invalid handled event is stored as invalid and final", async () => {
    const h = harness();
    const { contractId: _c, ...noContract } = PAYMENT_SUCCESS;
    expect(await h.send(noContract)).toEqual({ status: 200, outcome: "invalid:no_contract_id" });
    expect(h.calls).toEqual([]);
  });
});

describe("handleDelivery: logging", () => {
  it("logs outcome codes only, never the buyer's email, the secret or the body", async () => {
    const h = harness();
    await h.send(PAYMENT_SUCCESS);
    await h.send(REFUND_FOR_ORDER);
    await h.send("not json");
    await h.send(PAYMENT_SUCCESS, { apiKey: "wrong" });
    const all = h.logs.join("\n");
    expect(h.logs.length).toBeGreaterThan(0);
    for (const s of [SECRET, "test@lava.top", "wrong", "Тестовый", INVOICE_READBACK_COMPLETED.buyer.cardMask]) {
      expect(all).not.toContain(s);
    }
  });
});
