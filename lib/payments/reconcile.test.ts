import { describe, expect, it, vi } from "vitest";
import type { ReadInvoiceResult } from "./lava/client";
import type { RpcResult } from "./lava/handleDelivery";
import {
  PAID_LOOKBACK_MS,
  PENDING_MIN_AGE_MS,
  RECONCILE_MAX_ORDERS,
  reconcile,
  reconcileOrder,
  type ReconcileDeps,
  type ReconcileOrder,
} from "./reconcile";

const NOW = new Date("2026-12-15T04:00:00Z");
const HOUR = 60 * 60 * 1000;

function order(over: Partial<ReconcileOrder> = {}): ReconcileOrder {
  return {
    id: "order-1",
    status: "pending",
    invoiceId: "inv-1",
    amountMinor: 1900,
    currency: "EUR",
    createdAt: new Date(NOW.getTime() - 2 * HOUR).toISOString(),
    ...over,
  };
}

function invoice(status: "NEW" | "IN_PROGRESS" | "COMPLETED" | "FAILED", over: Record<string, unknown> = {}): ReadInvoiceResult {
  return { kind: "ok", invoice: { id: "inv-1", status, amountMinor: 1900, currency: "EUR", ...over } } as ReadInvoiceResult;
}

function deps(read: ReadInvoiceResult, rpc: RpcResult = { ok: true, status: "paid", order_id: "order-1" }) {
  const d = {
    listOrders: vi.fn(async () => [] as ReconcileOrder[]),
    readInvoice: vi.fn(async () => read),
    recordPayment: vi.fn(async () => rpc),
    closeOrder: vi.fn(async () => ({ ok: true }) as RpcResult),
    log: vi.fn(),
  } satisfies ReconcileDeps;
  return d;
}

describe("reconcileOrder: pending", () => {
  it("applies a payment lava completed, with lava's amount and currency", async () => {
    const d = deps(invoice("COMPLETED", { amountMinor: 1900, currency: "EUR" }));
    expect(await reconcileOrder(order(), d, NOW)).toBe("applied");
    expect(d.readInvoice).toHaveBeenCalledWith("inv-1");
    expect(d.recordPayment).toHaveBeenCalledWith({ invoiceId: "inv-1", contractId: "inv-1", amountMinor: 1900, currency: "EUR" });
    expect(d.closeOrder).not.toHaveBeenCalled();
  });

  it("reports a payment SQL already has as unchanged", async () => {
    const d = deps(invoice("COMPLETED"), { ok: true, already: true, status: "paid" });
    expect(await reconcileOrder(order(), d, NOW)).toBe("already");
  });

  it("logs a wrong amount as a mismatch; SQL refused it, so nothing opened", async () => {
    const d = deps(invoice("COMPLETED", { amountMinor: 100 }), { ok: false, error: "amount_mismatch", order_id: "order-1" });
    expect(await reconcileOrder(order(), d, NOW)).toBe("mismatch:amount");
    expect(d.recordPayment).toHaveBeenCalledWith(expect.objectContaining({ amountMinor: 100 }));
  });

  it("never records a completed invoice whose amount is unreadable", async () => {
    const d = deps(invoice("COMPLETED", { amountMinor: null }));
    expect(await reconcileOrder(order(), d, NOW)).toBe("mismatch:unreadable");
    expect(d.recordPayment).not.toHaveBeenCalled();
  });

  it("never records an answer about another invoice", async () => {
    const d = deps(invoice("COMPLETED", { id: "inv-other" }));
    expect(await reconcileOrder(order(), d, NOW)).toBe("mismatch:id");
    expect(d.recordPayment).not.toHaveBeenCalled();
  });

  it("closes a failed invoice as failed", async () => {
    const d = deps(invoice("FAILED"));
    expect(await reconcileOrder(order(), d, NOW)).toBe("failed");
    expect(d.closeOrder).toHaveBeenCalledWith("order-1", "failed");
  });

  it("leaves a NEW invoice alone within the day, and cancels it after", async () => {
    const young = deps(invoice("NEW"));
    expect(await reconcileOrder(order(), young, NOW)).toBe("waiting");
    expect(young.closeOrder).not.toHaveBeenCalled();

    const old = deps(invoice("NEW"));
    const day = order({ createdAt: new Date(NOW.getTime() - 25 * HOUR).toISOString() });
    expect(await reconcileOrder(day, old, NOW)).toBe("expired");
    expect(old.closeOrder).toHaveBeenCalledWith("order-1", "cancelled");
  });

  it("never cancels an invoice lava says is in progress, however old", async () => {
    const d = deps(invoice("IN_PROGRESS"));
    const old = order({ createdAt: new Date(NOW.getTime() - 72 * HOUR).toISOString() });
    expect(await reconcileOrder(old, d, NOW)).toBe("waiting");
    expect(d.closeOrder).not.toHaveBeenCalled();
  });

  it("cancels an invoice lava does not know only after the day", async () => {
    const young = deps({ kind: "not_found" });
    expect(await reconcileOrder(order(), young, NOW)).toBe("waiting");
    const old = deps({ kind: "not_found" });
    expect(await reconcileOrder(order({ createdAt: new Date(NOW.getTime() - 30 * HOUR).toISOString() }), old, NOW)).toBe("expired");
  });

  it("changes nothing when lava cannot be reached", async () => {
    const d = deps({ kind: "unavailable", reason: "timeout" });
    expect(await reconcileOrder(order(), d, NOW)).toBe("unavailable:timeout");
    expect(d.recordPayment).not.toHaveBeenCalled();
    expect(d.closeOrder).not.toHaveBeenCalled();
  });

  it("reports a close SQL refused as a mismatch", async () => {
    const d = deps(invoice("FAILED"));
    d.closeOrder.mockResolvedValueOnce({ ok: false, error: "bad_status" });
    expect(await reconcileOrder(order(), d, NOW)).toBe("mismatch:bad_status");
  });
});

describe("reconcileOrder: paid", () => {
  const paid = order({ status: "paid" });

  it("matches a completed invoice at the order's amount, writing nothing", async () => {
    const d = deps(invoice("COMPLETED"));
    expect(await reconcileOrder(paid, d, NOW)).toBe("match");
    expect(d.recordPayment).not.toHaveBeenCalled();
    expect(d.closeOrder).not.toHaveBeenCalled();
  });

  it.each([
    [invoice("FAILED"), "mismatch:paid_failed"],
    [invoice("NEW"), "mismatch:paid_new"],
    [invoice("COMPLETED", { amountMinor: 1800 }), "mismatch:paid_amount"],
    [invoice("COMPLETED", { currency: "USD" }), "mismatch:paid_amount"],
    [{ kind: "not_found" } as ReadInvoiceResult, "mismatch:paid_not_found"],
  ])("logs a disagreement as a mismatch and never revokes (%#)", async (read, outcome) => {
    const d = deps(read);
    expect(await reconcileOrder(paid, d, NOW)).toBe(outcome);
    expect(d.recordPayment).not.toHaveBeenCalled();
    expect(d.closeOrder).not.toHaveBeenCalled();
  });
});

describe("reconcile", () => {
  it("asks for pending orders an hour old and paid orders from the last 7 days", async () => {
    const d = deps(invoice("COMPLETED"));
    await reconcile(d, NOW);
    expect(d.listOrders).toHaveBeenCalledWith({
      pendingBefore: new Date(NOW.getTime() - PENDING_MIN_AGE_MS),
      paidSince: new Date(NOW.getTime() - PAID_LOOKBACK_MS),
      limit: RECONCILE_MAX_ORDERS + 1,
    });
  });

  it("counts outcomes, logs each with its order id, and survives a thrown dep", async () => {
    const d = deps(invoice("COMPLETED"));
    d.listOrders.mockResolvedValueOnce([
      order({ id: "a" }),
      order({ id: "b", status: "paid" }),
      order({ id: "c", invoiceId: null }),
      order({ id: "d" }),
    ]);
    d.recordPayment.mockResolvedValueOnce({ ok: true, status: "paid" }).mockRejectedValueOnce(new Error("db"));
    const s = await reconcile(d, NOW);
    expect(s).toMatchObject({ checked: 4, applied: 1, closed: 0, unchanged: 1, mismatches: 1, unavailable: 1, capped: false });
    expect(s.outcomes).toEqual([
      { orderId: "a", outcome: "applied" },
      { orderId: "b", outcome: "match" },
      { orderId: "c", outcome: "mismatch:no_invoice" },
      { orderId: "d", outcome: "error" },
    ]);
    expect(d.log).toHaveBeenCalledWith("applied", "a");
    expect(d.log).toHaveBeenCalledTimes(4);
  });

  it("takes at most the cap and says so", async () => {
    const d = deps(invoice("IN_PROGRESS"));
    d.listOrders.mockResolvedValueOnce(Array.from({ length: RECONCILE_MAX_ORDERS + 1 }, (_, i) => order({ id: `o${i}` })));
    const s = await reconcile(d, NOW);
    expect(s.checked).toBe(RECONCILE_MAX_ORDERS);
    expect(s.capped).toBe(true);
  });

  it("an empty run checks nothing", async () => {
    const d = deps(invoice("COMPLETED"));
    const s = await reconcile(d, NOW);
    expect(s.checked).toBe(0);
    expect(d.readInvoice).not.toHaveBeenCalled();
  });
});
