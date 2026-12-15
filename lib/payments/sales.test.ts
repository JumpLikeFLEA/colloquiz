import { describe, expect, it } from "vitest";
import {
  parseOfferRequest,
  parsePriceInput,
  planOfferChanges,
  priceInputValue,
  heldLabel,
  salesTotals,
  statusLabel,
  statusTone,
  toSalesOrder,
  type ActiveOffer,
  type SalesOrderRow,
} from "./sales";

const COURSE = "11111111-1111-4111-8111-111111111111";

function row(over: Partial<SalesOrderRow> = {}): SalesOrderRow {
  return {
    id: "o1",
    status: "paid",
    currency: "EUR",
    amount_minor: 1900,
    reversed_minor: 0,
    created_at: "2026-12-14T10:00:00Z",
    paid_at: "2026-12-14T10:01:00Z",
    reversed_at: null,
    receipt_email: "a@example.com",
    lava_invoice_id: "inv-1",
    held_reversal_kind: null,
    held_reversal_amount_minor: null,
    held_reversal_at: null,
    user_id: "u1",
    course: { title: "Future Imperfect", slug: "future-imperfect" },
    buyer: { display_name: "Anna" },
    ...over,
  };
}

describe("toSalesOrder", () => {
  it("names the buyer and keeps the email beside the name", () => {
    expect(toSalesOrder(row())).toMatchObject({ buyer: "Anna", buyerEmail: "a@example.com", buyerId: "u1", courseTitle: "Future Imperfect" });
  });
  it("falls back to the email when the account has no name", () => {
    expect(toSalesOrder(row({ buyer: { display_name: " " } }))).toMatchObject({ buyer: "a@example.com", buyerEmail: null });
  });
  it("says Deleted account once delete_my_account cleared the buyer and the email", () => {
    expect(toSalesOrder(row({ user_id: null, receipt_email: null, buyer: null }))).toMatchObject({
      buyer: "Deleted account",
      buyerId: null,
    });
  });
  it("keeps the receipt email and invoice id for the detail, with no held reversal", () => {
    expect(toSalesOrder(row({ buyer: { display_name: " " } }))).toMatchObject({
      receiptEmail: "a@example.com",
      lavaInvoiceId: "inv-1",
      held: null,
    });
  });
  it("carries a held reversal while one waits", () => {
    const o = toSalesOrder(
      row({
        status: "pending",
        held_reversal_kind: "chargeback",
        held_reversal_amount_minor: 1900,
        held_reversal_at: "2026-12-14T11:00:00Z",
      }),
    );
    expect(o.held).toEqual({ kind: "chargeback", amountMinor: 1900, at: "2026-12-14T11:00:00Z" });
    expect(heldLabel(o.held!.kind)).toBe("Chargeback");
    expect(heldLabel("refund_partial")).toBe("Partial refund");
  });
});

describe("status", () => {
  it.each([
    ["created", "Started", "open"],
    ["pending", "Awaiting payment", "open"],
    ["paid", "Paid", "paid"],
    ["failed", "Failed", "closed"],
    ["cancelled", "Cancelled", "closed"],
    ["refunded", "Refunded", "reversed"],
    ["partially_refunded", "Partly refunded", "paid"],
    ["charged_back", "Chargeback", "reversed"],
  ])("%s", (status, label, tone) => {
    expect(statusLabel(status)).toBe(label);
    expect(statusTone(status)).toBe(tone);
  });
});

describe("salesTotals", () => {
  it("sums kept money per currency, net of partial refunds, and skips everything else", () => {
    const orders = [
      row({ id: "a" }),
      row({ id: "b", status: "partially_refunded", reversed_minor: 500 }),
      row({ id: "c", status: "refunded", reversed_minor: 1900 }),
      row({ id: "d", status: "pending" }),
      row({ id: "e", currency: "USD", amount_minor: 2100 }),
    ].map(toSalesOrder);
    expect(salesTotals(orders)).toEqual([
      { currency: "EUR", amountMinor: 3300, count: 2 },
      { currency: "USD", amountMinor: 2100, count: 1 },
    ]);
  });
  it("is empty with no paid orders", () => {
    expect(salesTotals([toSalesOrder(row({ status: "failed" }))])).toEqual([]);
  });
});

describe("parsePriceInput", () => {
  it.each([
    ["19", 1900],
    ["19.5", 1950],
    ["19,50", 1950],
    ["€19", 1900],
    ["$ 21", 2100],
    ["0.99", 99],
    ["10000", 1_000_000],
  ])("%s -> %d", (raw, minor) => expect(parsePriceInput(raw)).toBe(minor));
  it.each(["", "0", "0.00", "-5", "19.999", "abc", "10000.01", "1e3", "19 . 5"])("refuses %j", (raw) =>
    expect(parsePriceInput(raw)).toBeNull(),
  );
  it("round-trips through the editor's value", () => {
    expect(priceInputValue(1900)).toBe("19");
    expect(priceInputValue(1950)).toBe("19.50");
    expect(parsePriceInput(priceInputValue(1950))).toBe(1950);
  });
});

describe("parseOfferRequest", () => {
  it("reads an offer id and the prices given", () => {
    expect(parseOfferRequest({ courseId: COURSE, lavaOfferId: " off-1 ", EUR: "19", USD: "" })).toEqual({
      ok: true,
      courseId: COURSE,
      request: { lavaOfferId: "off-1", prices: { EUR: 1900, USD: null } },
    });
  });
  it("reads stop as taking the course off sale", () => {
    expect(parseOfferRequest({ courseId: COURSE, stop: true })).toEqual({ ok: true, courseId: COURSE, request: null });
  });
  it.each([
    [null, "invalid_request"],
    [{ lavaOfferId: "x", EUR: "19" }, "invalid_request"],
    [{ courseId: COURSE, lavaOfferId: "", EUR: "19" }, "invalid_offer_id"],
    [{ courseId: COURSE, lavaOfferId: "has space", EUR: "19" }, "invalid_offer_id"],
    [{ courseId: COURSE, lavaOfferId: "x", EUR: "nineteen" }, "invalid_price"],
    [{ courseId: COURSE, lavaOfferId: "x", EUR: 19 }, "invalid_price"],
    [{ courseId: COURSE, lavaOfferId: "x", EUR: "", USD: " " }, "no_price"],
  ])("refuses %j", (body, error) => {
    expect(parseOfferRequest(body)).toEqual({ ok: false, error });
  });
});

describe("planOfferChanges", () => {
  const eur: ActiveOffer = { id: "eur-1", currency: "EUR", amountMinor: 1900, lavaOfferId: "off-1" };
  const usd: ActiveOffer = { id: "usd-1", currency: "USD", amountMinor: 2100, lavaOfferId: "off-1" };

  it("changes nothing when the price and offer id are the same", () => {
    expect(planOfferChanges([eur, usd], { lavaOfferId: "off-1", prices: { EUR: 1900, USD: 2100 } })).toEqual({ retire: [], add: [] });
  });
  it("retires and replaces only the currency whose price changed", () => {
    expect(planOfferChanges([eur, usd], { lavaOfferId: "off-1", prices: { EUR: 2500, USD: 2100 } })).toEqual({
      retire: ["eur-1"],
      add: [{ currency: "EUR", amountMinor: 2500, lavaOfferId: "off-1" }],
    });
  });
  it("replaces both when lava's offer id changes", () => {
    const plan = planOfferChanges([eur, usd], { lavaOfferId: "off-2", prices: { EUR: 1900, USD: 2100 } });
    expect(plan.retire).toEqual(["eur-1", "usd-1"]);
    expect(plan.add.map((a) => a.lavaOfferId)).toEqual(["off-2", "off-2"]);
  });
  it("retires a currency left empty, and adds a new one", () => {
    expect(planOfferChanges([eur], { lavaOfferId: "off-1", prices: { EUR: null, USD: 2100 } })).toEqual({
      retire: ["eur-1"],
      add: [{ currency: "USD", amountMinor: 2100, lavaOfferId: "off-1" }],
    });
  });
  it("retires everything when the course goes off sale", () => {
    expect(planOfferChanges([eur, usd], null)).toEqual({ retire: ["eur-1", "usd-1"], add: [] });
  });
});
