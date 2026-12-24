import { describe, expect, it, vi } from "vitest";
import { runCheckout, type CheckoutDeps, type CheckoutInput } from "./checkoutFlow";

const input: CheckoutInput = {
  userId: "u1",
  product: { kind: "course", slug: "future-imperfect" },
  currency: "EUR",
  email: "buyer@example.com",
  buyerLanguage: "RU",
  origin: "https://colloquiz.app",
};

function deps(over: Partial<CheckoutDeps> = {}) {
  const calls: string[] = [];
  const d: CheckoutDeps = {
    findProductId: vi.fn(async () => "c1"),
    createOrder: vi.fn(async () => ({ ok: true, order_id: "o1", lava_offer_id: "lo1", currency: "EUR", amount_minor: 1900 })),
    createInvoice: vi.fn(async () => ({ kind: "ok" as const, invoiceId: "inv1", paymentUrl: "https://app.lava.top/pay/inv1" })),
    attachInvoice: vi.fn(async () => ({ ok: true })),
    closeOrder: vi.fn(async () => {
      calls.push("close");
    }),
    log: (c) => calls.push(c),
    ...over,
  };
  return { d, calls };
}

describe("runCheckout", () => {
  it("creates the order, the invoice, attaches it, then sends the buyer to lava", async () => {
    const { d, calls } = deps();
    const r = await runCheckout(input, d);
    expect(r).toEqual({ to: "https://app.lava.top/pay/inv1", external: true });
    expect(d.createOrder).toHaveBeenCalledWith({ userId: "u1", product: { kind: "course", id: "c1" }, currency: "EUR", email: "buyer@example.com" });
    expect(d.createInvoice).toHaveBeenCalledWith({
      email: "buyer@example.com",
      offerId: "lo1",
      currency: "EUR",
      successful_return_url: "https://colloquiz.app/courses/future-imperfect/purchase?order=o1",
      failure_return_url: "https://colloquiz.app/courses/future-imperfect/purchase?order=o1",
      cancel_return_url: "https://colloquiz.app/courses/future-imperfect/purchase?order=o1",
      buyerLanguage: "RU",
    });
    expect(d.attachInvoice).toHaveBeenCalledWith("o1", "inv1");
    expect(d.closeOrder).not.toHaveBeenCalled();
    expect(calls).toEqual(["redirect_to_lava"]);
  });

  it("attaches the invoice before answering (no redirect if attach never ran)", async () => {
    const order: string[] = [];
    const { d } = deps({
      createInvoice: vi.fn(async () => {
        order.push("invoice");
        return { kind: "ok" as const, invoiceId: "inv1", paymentUrl: "https://app.lava.top/pay/inv1" };
      }),
      attachInvoice: vi.fn(async () => {
        order.push("attach");
        return { ok: true };
      }),
    });
    await runCheckout(input, d);
    expect(order).toEqual(["invoice", "attach"]);
  });

  it("sends a buyer who already has the course to the course", async () => {
    const { d } = deps({ createOrder: vi.fn(async () => ({ ok: false, error: "has_access" })) });
    expect(await runCheckout(input, d)).toEqual({ to: "/courses/future-imperfect", external: false });
    expect(d.createInvoice).not.toHaveBeenCalled();
  });

  it("sends a buyer with a pending order to that order's return page, making no second invoice", async () => {
    const { d } = deps({ createOrder: vi.fn(async () => ({ ok: false, error: "order_pending", order_id: "p9" })) });
    expect(await runCheckout(input, d)).toEqual({ to: "/courses/future-imperfect/purchase?order=p9", external: false });
    expect(d.createInvoice).not.toHaveBeenCalled();
  });

  it("sends a deleted account back with account_deleted, creating nothing at lava (PAY-013)", async () => {
    const { d, calls } = deps({ createOrder: vi.fn(async () => ({ ok: false, error: "user_not_found" })) });
    expect(await runCheckout(input, d)).toEqual({ to: "/courses/future-imperfect/buy?error=account_deleted", external: false });
    expect(d.createInvoice).not.toHaveBeenCalled();
    expect(calls).toEqual(["order_account_deleted"]);
    const b = deps({ createOrder: vi.fn(async () => ({ ok: false, error: "user_not_found" })) });
    expect(await runCheckout({ ...input, product: { kind: "bundle", slug: "p1" } }, b.d)).toEqual({
      to: "/packages/p1/buy?error=account_deleted",
      external: false,
    });
  });

  it("logs an unrecognised refusal with its code, never only order_unavailable (PAY-013)", async () => {
    const { d, calls } = deps({ createOrder: vi.fn(async () => ({ ok: false, error: "seat_frozen" })) });
    expect(await runCheckout(input, d)).toEqual({ to: "/courses/future-imperfect/buy?error=unavailable", external: false });
    expect(d.createInvoice).not.toHaveBeenCalled();
    expect(calls).toEqual(["order_unavailable:seat_frozen"]);
  });

  it("goes back with no_offer for an unknown course or no offer in that currency", async () => {
    const a = deps({ findProductId: vi.fn(async () => null) });
    expect(await runCheckout(input, a.d)).toEqual({ to: "/courses/future-imperfect/buy?error=no_offer", external: false });
    expect(a.d.createOrder).not.toHaveBeenCalled();
    const b = deps({ createOrder: vi.fn(async () => ({ ok: false, error: "no_offer" })) });
    expect(await runCheckout(input, b.d)).toEqual({ to: "/courses/future-imperfect/buy?error=no_offer", external: false });
  });

  it("closes the order and goes back when lava refuses the invoice", async () => {
    const { d, calls } = deps({ createInvoice: vi.fn(async () => ({ kind: "failed" as const, reason: "http_500" })) });
    expect(await runCheckout(input, d)).toEqual({ to: "/courses/future-imperfect/buy?error=unavailable", external: false });
    expect(d.closeOrder).toHaveBeenCalledWith("o1");
    expect(d.attachInvoice).not.toHaveBeenCalled();
    expect(calls).toEqual(["invoice_http_500", "close"]);
  });

  it("closes the order and never shows lava's page when the attach fails or throws", async () => {
    for (const attachInvoice of [vi.fn(async () => ({ ok: false })), vi.fn(async () => Promise.reject(new Error("db")))]) {
      const { d } = deps({ attachInvoice });
      const r = await runCheckout(input, d);
      expect(r.external).toBe(false);
      expect(r.to).toBe("/courses/future-imperfect/buy?error=unavailable");
      expect(d.closeOrder).toHaveBeenCalledWith("o1");
    }
  });

  it("answers unavailable when the database throws, and survives a failing close", async () => {
    const a = deps({ createOrder: vi.fn(async () => Promise.reject(new Error("db"))) });
    expect((await runCheckout(input, a.d)).to).toBe("/courses/future-imperfect/buy?error=unavailable");
    const b = deps({
      createInvoice: vi.fn(async () => ({ kind: "failed" as const, reason: "timeout" })),
      closeOrder: vi.fn(async () => Promise.reject(new Error("db"))),
    });
    const r = await runCheckout(input, b.d);
    expect(r.to).toBe("/courses/future-imperfect/buy?error=unavailable");
  });

  it("goes back with other_order_pending when another open checkout opens the same course (145)", async () => {
    const { d, calls } = deps({ createOrder: vi.fn(async () => ({ ok: false, error: "other_order_pending", order_id: "b9" })) });
    expect(await runCheckout(input, d)).toEqual({
      to: "/courses/future-imperfect/buy?error=other_order_pending",
      external: false,
    });
    expect(d.createInvoice).not.toHaveBeenCalled();
    expect(calls).toEqual(["order_other_pending"]);
  });
});

describe("runCheckout, a bundle (PAY-011)", () => {
  const bundle: CheckoutInput = { ...input, product: { kind: "bundle", slug: "p1" } };

  it("orders the bundle by id and returns the buyer to the bundle's return page", async () => {
    const { d } = deps({ findProductId: vi.fn(async () => "b1") });
    expect(await runCheckout(bundle, d)).toEqual({ to: "https://app.lava.top/pay/inv1", external: true });
    expect(d.findProductId).toHaveBeenCalledWith({ kind: "bundle", slug: "p1" });
    expect(d.createOrder).toHaveBeenCalledWith({ userId: "u1", product: { kind: "bundle", id: "b1" }, currency: "EUR", email: "buyer@example.com" });
    expect(d.createInvoice).toHaveBeenCalledWith(
      expect.objectContaining({ successful_return_url: "https://colloquiz.app/packages/p1/purchase?order=o1" }),
    );
  });

  it("sends has_access to the bundle's buy page, order_pending to that order, refusals back to it", async () => {
    const a = deps({ createOrder: vi.fn(async () => ({ ok: false, error: "has_access" })) });
    expect(await runCheckout(bundle, a.d)).toEqual({ to: "/packages/p1/buy", external: false });
    const b = deps({ createOrder: vi.fn(async () => ({ ok: false, error: "order_pending", order_id: "p9" })) });
    expect(await runCheckout(bundle, b.d)).toEqual({ to: "/packages/p1/purchase?order=p9", external: false });
    const c = deps({ createOrder: vi.fn(async () => ({ ok: false, error: "bundle_unavailable" })) });
    expect(await runCheckout(bundle, c.d)).toEqual({ to: "/packages/p1/buy?error=no_offer", external: false });
    const e = deps({ findProductId: vi.fn(async () => Promise.reject(new Error("db"))) });
    expect(await runCheckout(bundle, e.d)).toEqual({ to: "/packages/p1/buy?error=unavailable", external: false });
  });
});