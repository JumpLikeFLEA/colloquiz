import { describe, expect, it } from "vitest";
import {
  CHARGEBACK_INITIATED,
  PAYMENT_FAILED,
  PAYMENT_SUCCESS,
  REFUND_SUCCESS,
  SUBSCRIPTION_RECURRING_SUCCESS,
} from "./fixtures";
import { isAuthorizedDelivery, parseDelivery, toMinorUnits } from "./webhook";

const parse = (body: unknown) => {
  const raw = JSON.stringify(body);
  return parseDelivery(JSON.parse(raw), raw);
};
const basic = (s: string) => `Basic ${Buffer.from(s, "utf8").toString("base64")}`;

describe("isAuthorizedDelivery", () => {
  const secret = "s3cret-value";

  it("accepts the secret as X-Api-Key (positive control)", () => {
    expect(isAuthorizedDelivery({ apiKey: secret, authorization: null }, secret)).toBe(true);
  });

  it("accepts the secret as Basic login:password", () => {
    expect(isAuthorizedDelivery({ apiKey: null, authorization: basic(secret) }, secret)).toBe(true);
    expect(isAuthorizedDelivery({ apiKey: null, authorization: basic("lava:pw") }, "lava:pw")).toBe(true);
  });

  it("refuses a wrong, a missing, a prefix and a longer secret", () => {
    for (const apiKey of ["wrong", "", null, "s3cret", "s3cret-value ", "S3CRET-VALUE"]) {
      expect(isAuthorizedDelivery({ apiKey, authorization: null }, secret)).toBe(false);
    }
    expect(isAuthorizedDelivery({ apiKey: null, authorization: basic("nope") }, secret)).toBe(false);
    expect(isAuthorizedDelivery({ apiKey: null, authorization: `Bearer ${secret}` }, secret)).toBe(false);
  });

  it("refuses everything when the secret is unset or empty", () => {
    expect(isAuthorizedDelivery({ apiKey: "", authorization: null }, "")).toBe(false);
    expect(isAuthorizedDelivery({ apiKey: "x", authorization: null }, undefined)).toBe(false);
  });

  it("accepts when either header carries it", () => {
    expect(isAuthorizedDelivery({ apiKey: "wrong", authorization: basic(secret) }, secret)).toBe(true);
  });
});

describe("toMinorUnits", () => {
  it("converts lava's decimals exactly", () => {
    expect(toMinorUnits(40254.19)).toBe(4025419);
    expect(toMinorUnits(5)).toBe(500);
    expect(toMinorUnits(0.1 + 0.2)).toBe(30);
    expect(toMinorUnits(2049.85)).toBe(204985);
    expect(toMinorUnits("5.00")).toBe(500);
    expect(toMinorUnits(0)).toBe(0);
  });

  it("refuses what is not a two-decimal non-negative amount", () => {
    for (const v of [1.005, -1, NaN, Infinity, "5,00", "", "abc", null, undefined, {}, 3e7]) {
      expect(toMinorUnits(v)).toBeNull();
    }
  });
});

describe("parseDelivery: the flat camelCase payment shape", () => {
  it("reads payment.success", () => {
    const d = parse(PAYMENT_SUCCESS);
    expect(d.eventType).toBe("payment.success");
    expect(d.event).toEqual({ kind: "payment_success", contractId: PAYMENT_SUCCESS.contractId });
    expect(d.dedupeKey).toBe(`contract:${PAYMENT_SUCCESS.contractId}:payment.success`);
  });

  it("reads payment.failed, with a key distinct from the same contract's success", () => {
    const d = parse(PAYMENT_FAILED);
    expect(d.event).toEqual({ kind: "payment_failed", contractId: PAYMENT_FAILED.contractId });
    expect(d.dedupeKey).not.toBe(parse(PAYMENT_SUCCESS).dedupeKey);
  });

  it("a payment event with no contractId is invalid, keyed by its body", () => {
    const { contractId: _c, ...rest } = PAYMENT_SUCCESS;
    const d = parse(rest);
    expect(d.event).toEqual({ kind: "invalid", reason: "no_contract_id" });
    expect(d.dedupeKey).toMatch(/^body:[0-9a-f]{64}$/);
  });
});

describe("parseDelivery: the wrapped snake_case reversal shape", () => {
  it("reads a full refund", () => {
    const d = parse(REFUND_SUCCESS);
    expect(d.eventType).toBe("refund.success");
    expect(d.event).toEqual({
      kind: "reversal",
      reversalKind: "refund_full",
      parentInvoiceId: REFUND_SUCCESS.data.parent_invoice_id,
      amountMinor: 4025419,
    });
    expect(d.dedupeKey).toBe(`event:${REFUND_SUCCESS.event_id}`);
  });

  it("reads a partial refund", () => {
    const d = parse({ ...REFUND_SUCCESS, data: { ...REFUND_SUCCESS.data, refund_type: "partial", amount: 10 } });
    expect(d.event).toMatchObject({ reversalKind: "refund_partial", amountMinor: 1000 });
  });

  it("reads a chargeback", () => {
    const d = parse(CHARGEBACK_INITIATED);
    expect(d.event).toEqual({
      kind: "reversal",
      reversalKind: "chargeback",
      parentInvoiceId: CHARGEBACK_INITIATED.data.parent_invoice_id,
      amountMinor: 4025419,
    });
    expect(d.dedupeKey).toBe(`event:${CHARGEBACK_INITIATED.event_id}`);
  });

  it("is invalid without parent_invoice_id or with an unknown refund_type", () => {
    const { parent_invoice_id: _p, ...noParent } = REFUND_SUCCESS.data;
    expect(parse({ ...REFUND_SUCCESS, data: noParent }).event).toEqual({ kind: "invalid", reason: "no_parent_invoice_id" });
    expect(parse({ ...REFUND_SUCCESS, data: { ...REFUND_SUCCESS.data, refund_type: "other" } }).event).toEqual({
      kind: "invalid",
      reason: "unknown_refund_type",
    });
  });
});

describe("parseDelivery: the dedupe key", () => {
  it("is the same for a redelivery and differs between events", () => {
    expect(parse(PAYMENT_SUCCESS).dedupeKey).toBe(parse(structuredClone(PAYMENT_SUCCESS)).dedupeKey);
    const keys = [PAYMENT_SUCCESS, PAYMENT_FAILED, REFUND_SUCCESS, CHARGEBACK_INITIATED].map((b) => parse(b).dedupeKey);
    expect(new Set(keys).size).toBe(4);
  });

  it("keeps an event_id apart from a contractId with the same value (lava's own examples share one)", () => {
    expect(REFUND_SUCCESS.event_id).toBe(PAYMENT_SUCCESS.contractId);
    expect(parse(REFUND_SUCCESS).dedupeKey).not.toBe(parse(PAYMENT_SUCCESS).dedupeKey);
  });

  it("keys an event with neither id by the exact body", () => {
    const a = parse({ hello: 1 });
    expect(a.dedupeKey).toBe(parse({ hello: 1 }).dedupeKey);
    expect(a.dedupeKey).not.toBe(parse({ hello: 2 }).dedupeKey);
  });
});

describe("parseDelivery: unknown and unhandled events", () => {
  it("ignores subscription events lava may send", () => {
    const d = parse(SUBSCRIPTION_RECURRING_SUCCESS);
    expect(d.eventType).toBe("subscription.recurring.payment.success");
    expect(d.event).toEqual({ kind: "ignored" });
  });

  it("ignores an event type lava adds later, and a body with no type", () => {
    expect(parse({ eventType: "payout.done", contractId: "x" }).event).toEqual({ kind: "ignored" });
    const none = parse({ foo: "bar" });
    expect(none.eventType).toBe("unknown");
    expect(none.event).toEqual({ kind: "ignored" });
  });

  it("does not throw on a non-object body", () => {
    for (const b of [null, 42, "text", [1, 2]]) {
      expect(parseDelivery(b, JSON.stringify(b)).event).toEqual({ kind: "ignored" });
    }
  });

  it("caps a long event type at 100 characters", () => {
    expect(parse({ eventType: "x".repeat(150) }).eventType).toHaveLength(100);
  });
});
