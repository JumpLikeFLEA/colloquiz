import { describe, expect, it } from "vitest";
import {
  buyPath,
  formatPrice,
  isReceiptEmail,
  isSameOriginPost,
  parseCheckoutError,
  parseCheckoutForm,
  productBuyPath,
  productPurchasePath,
  purchasePath,
  purchaseState,
  readBundleQuote,
  readOrderOutcome,
  sortOffers,
} from "./checkout";

const form = (fields: Record<string, string>) => ({ get: (k: string) => (k in fields ? fields[k] : null) });
const good = { course: "future-imperfect", currency: "EUR", email: " Buyer@Example.com ", consent: "yes" };

describe("parseCheckoutForm", () => {
  it("accepts a complete form and trims the email", () => {
    expect(parseCheckoutForm(form(good))).toEqual({
      ok: true,
      product: { kind: "course", slug: "future-imperfect" },
      currency: "EUR",
      email: "Buyer@Example.com",
    });
  });

  it("refuses RUB and anything but EUR or USD (0293)", () => {
    expect(parseCheckoutForm(form({ ...good, currency: "RUB" }))).toMatchObject({ ok: false, error: "invalid_currency" });
    expect(parseCheckoutForm(form({ ...good, currency: "" }))).toMatchObject({ ok: false, error: "invalid_currency" });
    expect(parseCheckoutForm(form({ ...good, currency: "USD" }))).toMatchObject({ ok: true, currency: "USD" });
  });

  it("requires the consent box", () => {
    const { consent: _c, ...noConsent } = good;
    expect(parseCheckoutForm(form(noConsent))).toMatchObject({ ok: false, error: "no_consent", product: { kind: "course", slug: "future-imperfect" } });
    expect(parseCheckoutForm(form({ ...good, consent: "on" }))).toMatchObject({ ok: false, error: "no_consent" });
  });

  it("refuses a missing or malformed email", () => {
    expect(parseCheckoutForm(form({ ...good, email: "" }))).toMatchObject({ ok: false, error: "invalid_email" });
    expect(parseCheckoutForm(form({ ...good, email: "no-at-sign" }))).toMatchObject({ ok: false, error: "invalid_email" });
  });

  it("refuses a course slug that could not be one, with no slug to send back to", () => {
    expect(parseCheckoutForm(form({ ...good, course: "../etc" }))).toEqual({ ok: false, product: null, error: "no_offer" });
    expect(parseCheckoutForm(form({ ...good, course: "" }))).toEqual({ ok: false, product: null, error: "no_offer" });
  });

  it("reads a bundle form, by its package key, with the same field rules (PAY-011)", () => {
    const { course: _c, ...rest } = good;
    expect(parseCheckoutForm(form({ ...rest, bundle: "p1" }))).toEqual({
      ok: true,
      product: { kind: "bundle", slug: "p1" },
      currency: "EUR",
      email: "Buyer@Example.com",
    });
    expect(parseCheckoutForm(form({ ...rest, bundle: "p1", consent: "" }))).toMatchObject({
      ok: false,
      error: "no_consent",
      product: { kind: "bundle", slug: "p1" },
    });
    expect(parseCheckoutForm(form({ ...rest, bundle: "x".repeat(65) }))).toEqual({ ok: false, product: null, error: "no_offer" });
  });

  it("refuses a form naming both a course and a bundle", () => {
    expect(parseCheckoutForm(form({ ...good, bundle: "p1" }))).toEqual({ ok: false, product: null, error: "no_offer" });
  });

  it("ignores non-string values (a File)", () => {
    expect(parseCheckoutForm({ get: () => new Blob() })).toEqual({ ok: false, product: null, error: "no_offer" });
  });
});

describe("isReceiptEmail", () => {
  it("matches create_payment_order's rule (131)", () => {
    expect(isReceiptEmail("a@b")).toBe(true);
    expect(isReceiptEmail("a b@c.d")).toBe(false);
    expect(isReceiptEmail("@")).toBe(false);
    expect(isReceiptEmail(`${"a".repeat(320)}@b.c`)).toBe(false);
  });
});

describe("readOrderOutcome", () => {
  it("reads a created order", () => {
    expect(
      readOrderOutcome({ ok: true, order_id: "o1", offer_id: "x", lava_offer_id: "lo1", currency: "USD", amount_minor: 1900 }),
    ).toEqual({ kind: "created", orderId: "o1", lavaOfferId: "lo1", currency: "USD" });
  });

  it("maps each refusal", () => {
    expect(readOrderOutcome({ ok: false, error: "has_access" })).toEqual({ kind: "has_access" });
    expect(readOrderOutcome({ ok: false, error: "order_pending", order_id: "p1" })).toEqual({ kind: "pending", orderId: "p1" });
    expect(readOrderOutcome({ ok: false, error: "no_offer" })).toEqual({ kind: "no_offer" });
    expect(readOrderOutcome({ ok: false, error: "course_not_found" })).toEqual({ kind: "no_offer" });
    expect(readOrderOutcome({ ok: false, error: "invalid_email" })).toEqual({ kind: "invalid_email" });
  });

  it("reads user_not_found as a deleted account, its own outcome (PAY-013)", () => {
    expect(readOrderOutcome({ ok: false, error: "user_not_found" })).toEqual({ kind: "account_deleted" });
  });

  it("keeps an unknown error's code as the reason, and only a code (PAY-013)", () => {
    expect(readOrderOutcome({ ok: false, error: "seat_frozen" })).toEqual({ kind: "unavailable", reason: "seat_frozen" });
    expect(readOrderOutcome({ ok: false })).toEqual({ kind: "unavailable", reason: "no_error" });
    expect(readOrderOutcome({ ok: false, error: "buyer@example.com" })).toEqual({ kind: "unavailable", reason: "unreadable" });
    expect(readOrderOutcome({ ok: false, error: 42 })).toEqual({ kind: "unavailable", reason: "unreadable" });
    expect(readOrderOutcome({ ok: false, error: "x".repeat(65) })).toEqual({ kind: "unavailable", reason: "unreadable" });
  });

  it("maps the bundle path's refusals (145)", () => {
    expect(readOrderOutcome({ ok: false, error: "other_order_pending", order_id: "p2" })).toEqual({
      kind: "other_pending",
      orderId: "p2",
    });
    expect(readOrderOutcome({ ok: false, error: "other_order_pending" })).toEqual({ kind: "unavailable", reason: "other_order_pending_no_id" });
    expect(readOrderOutcome({ ok: false, error: "bundle_not_found" })).toEqual({ kind: "no_offer" });
    expect(readOrderOutcome({ ok: false, error: "bundle_unavailable" })).toEqual({ kind: "no_offer" });
  });

  it("treats an unreadable answer as unavailable, never as created", () => {
    expect(readOrderOutcome(null)).toEqual({ kind: "unavailable", reason: "no_error" });
    expect(readOrderOutcome({ ok: true, order_id: "o1" })).toEqual({ kind: "unavailable", reason: "created_unreadable" });
    expect(readOrderOutcome({ ok: false, error: "order_pending" })).toEqual({ kind: "unavailable", reason: "order_pending_no_id" });
  });
});

describe("purchaseState", () => {
  it("maps every status 131 allows", () => {
    expect(
      ["created", "pending", "paid", "failed", "cancelled", "refunded", "partially_refunded", "charged_back"].map(purchaseState),
    ).toEqual(["pending", "pending", "paid", "failed", "failed", "reversed", "paid", "reversed"]);
  });
});

describe("paths and codes", () => {
  it("builds the buy and return paths", () => {
    expect(buyPath("future-imperfect")).toBe("/courses/future-imperfect/buy");
    expect(purchasePath("future-imperfect", "abc")).toBe("/courses/future-imperfect/purchase?order=abc");
    expect(productBuyPath({ kind: "course", slug: "x" })).toBe("/courses/x/buy");
    expect(productBuyPath({ kind: "bundle", slug: "p1" })).toBe("/packages/p1/buy");
    expect(productPurchasePath({ kind: "bundle", slug: "p1" }, "abc")).toBe("/packages/p1/purchase?order=abc");
    expect(productPurchasePath({ kind: "course", slug: "x" }, "abc")).toBe("/courses/x/purchase?order=abc");
  });

  it("knows only its own error codes", () => {
    expect(parseCheckoutError("no_consent")).toBe("no_consent");
    expect(parseCheckoutError("<script>")).toBeNull();
    expect(parseCheckoutError(undefined)).toBeNull();
  });

  it("accepts a same-origin or Origin-less POST only", () => {
    expect(isSameOriginPost("https://colloquiz.app", "https://colloquiz.app")).toBe(true);
    expect(isSameOriginPost(null, "https://colloquiz.app")).toBe(true);
    expect(isSameOriginPost("https://evil.example", "https://colloquiz.app")).toBe(false);
    expect(isSameOriginPost("null", "https://colloquiz.app")).toBe(false);
  });
});

describe("formatPrice and sortOffers", () => {
  it("drops zero cents and keeps real ones", () => {
    expect(formatPrice(1900, "EUR", "en")).toBe("€19");
    expect(formatPrice(1950, "USD", "en")).toBe("US$19.50");
    expect(formatPrice(1900, "EUR", "ru").replace(/\s/g, " ")).toBe("19 €");
  });

  it("keeps the code form for Studio and gives buyers the short form", () => {
    const ru = (s: string) => s.replace(/\s/g, " ");
    // "code", the default: Studio's sales.
    expect(formatPrice(500, "USD", "en", "code")).toBe("US$5");
    expect(formatPrice(500, "EUR", "en", "code")).toBe("€5");
    // "short": the buy page, the course page's buy link, the return page.
    expect(formatPrice(500, "EUR", "en", "short")).toBe("€5");
    expect(formatPrice(500, "USD", "en", "short")).toBe("$5");
    expect(formatPrice(1950, "USD", "en", "short")).toBe("$19.50");
    expect(ru(formatPrice(500, "EUR", "ru", "short"))).toBe("5 €");
    expect(ru(formatPrice(500, "USD", "ru", "short"))).toBe("5 $");
  });

  it("lists EUR before USD", () => {
    expect(sortOffers([{ currency: "USD", amountMinor: 1 }, { currency: "EUR", amountMinor: 2 }]).map((o) => o.currency)).toEqual([
      "EUR",
      "USD",
    ]);
  });
});

describe("readBundleQuote", () => {
  it("reads a quote, offers EUR first, and keeps the courses left in order", () => {
    expect(
      readBundleQuote({
        ok: true,
        bundle_id: "b1",
        owned_count: 1,
        left: ["c2", "c3"],
        offers: [
          { currency: "USD", amount_minor: 4500 },
          { currency: "EUR", amount_minor: 4000 },
        ],
      }),
    ).toEqual({
      ok: true,
      bundleId: "b1",
      ownedCount: 1,
      left: ["c2", "c3"],
      offers: [
        { currency: "EUR", amountMinor: 4000 },
        { currency: "USD", amountMinor: 4500 },
      ],
    });
  });

  it("keeps an empty offer list (no price for this owned count) and an empty left (owns all)", () => {
    expect(readBundleQuote({ ok: true, bundle_id: "b1", owned_count: 3, left: [], offers: [] })).toMatchObject({
      ok: true,
      left: [],
      offers: [],
    });
  });

  it("drops a malformed offer and never invents a price from a broken answer", () => {
    expect(
      readBundleQuote({ ok: true, bundle_id: "b1", owned_count: 0, left: ["c1"], offers: [{ currency: "RUB", amount_minor: 1 }, { currency: "EUR", amount_minor: 0 }] }),
    ).toMatchObject({ ok: true, offers: [] });
    expect(readBundleQuote({ ok: true, bundle_id: "b1", owned_count: -1, left: [], offers: [] })).toEqual({ ok: false, error: "bundle_unavailable" });
    expect(readBundleQuote({ ok: true, bundle_id: "b1", owned_count: 0, left: [1], offers: [] })).toEqual({ ok: false, error: "bundle_unavailable" });
    expect(readBundleQuote(null)).toEqual({ ok: false, error: "bundle_unavailable" });
    expect(readBundleQuote({ ok: false, error: "bundle_not_found" })).toEqual({ ok: false, error: "bundle_not_found" });
    expect(readBundleQuote({ ok: false, error: "weird" })).toEqual({ ok: false, error: "bundle_unavailable" });
  });
});