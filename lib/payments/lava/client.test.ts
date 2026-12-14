import { describe, expect, it, vi } from "vitest";
import {
  buildInvoiceRequest,
  createInvoice,
  parseInvoiceCreated,
  parseInvoiceReadback,
  readInvoice,
} from "./client";
import { INVOICE_CREATED, INVOICE_READBACK_COMPLETED } from "./fixtures";

const KEY = "test-api-key-value";

function fakeFetch(status: number, body: unknown) {
  return vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
    new Response(typeof body === "string" ? body : JSON.stringify(body), { status }),
  ) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

describe("buildInvoiceRequest", () => {
  it("is the CreateInvoiceV3Request body with our return URL in all three slots", () => {
    expect(
      buildInvoiceRequest({
        email: " buyer@example.com ",
        offerId: "836b9fc5-7ae9-4a27-9642-592bc44072b7",
        currency: "USD",
        returnUrl: "https://colloquiz.app/courses/x/purchase?order=o1",
      }),
    ).toEqual({
      email: "buyer@example.com",
      offerId: "836b9fc5-7ae9-4a27-9642-592bc44072b7",
      currency: "USD",
      successful_return_url: "https://colloquiz.app/courses/x/purchase?order=o1",
      failure_return_url: "https://colloquiz.app/courses/x/purchase?order=o1",
      cancel_return_url: "https://colloquiz.app/courses/x/purchase?order=o1",
    });
  });

  it("adds buyerLanguage only when given", () => {
    const b = buildInvoiceRequest({ email: "a@b.c", offerId: "o", currency: "EUR", returnUrl: "https://x", buyerLanguage: "RU" });
    expect(b.buyerLanguage).toBe("RU");
  });
});

describe("parseInvoiceCreated", () => {
  it("reads the fixture", () => {
    expect(parseInvoiceCreated(INVOICE_CREATED)).toEqual({
      invoiceId: INVOICE_CREATED.id,
      paymentUrl: INVOICE_CREATED.paymentUrl,
    });
  });

  it("refuses a missing id, a missing or non-https payment URL", () => {
    expect(parseInvoiceCreated({ ...INVOICE_CREATED, id: "" })).toBeNull();
    expect(parseInvoiceCreated({ ...INVOICE_CREATED, paymentUrl: null })).toBeNull();
    expect(parseInvoiceCreated({ ...INVOICE_CREATED, paymentUrl: "javascript:alert(1)" })).toBeNull();
    expect(parseInvoiceCreated(null)).toBeNull();
  });

  it("takes a loopback http page only when told the API is the local stub (0317)", () => {
    const stubbed = { ...INVOICE_CREATED, paymentUrl: "http://127.0.0.1:4175/pay/x" };
    expect(parseInvoiceCreated(stubbed)).toBeNull();
    expect(parseInvoiceCreated(stubbed, { allowLoopbackHttp: true })).toMatchObject({ paymentUrl: stubbed.paymentUrl });
    expect(parseInvoiceCreated({ ...INVOICE_CREATED, paymentUrl: "http://example.test/pay" }, { allowLoopbackHttp: true })).toBeNull();
    // A host that merely starts like a loopback one is not one.
    expect(parseInvoiceCreated({ ...INVOICE_CREATED, paymentUrl: "http://127.0.0.1.evil.test/pay" }, { allowLoopbackHttp: true })).toBeNull();
  });
});

describe("parseInvoiceReadback", () => {
  it("reads the fixture: status, amount in minor units, currency", () => {
    expect(parseInvoiceReadback(INVOICE_READBACK_COMPLETED)).toEqual({
      id: INVOICE_READBACK_COMPLETED.id,
      status: "COMPLETED",
      amountMinor: 4025419,
      currency: "EUR",
    });
  });

  it("keeps an unpaid status and nulls an unreadable receipt", () => {
    expect(parseInvoiceReadback({ ...INVOICE_READBACK_COMPLETED, status: "IN_PROGRESS", receipt: undefined })).toEqual({
      id: INVOICE_READBACK_COMPLETED.id,
      status: "IN_PROGRESS",
      amountMinor: null,
      currency: null,
    });
    expect(parseInvoiceReadback({ ...INVOICE_READBACK_COMPLETED, receipt: { amount: "x", currency: "GBP" } })).toMatchObject({
      amountMinor: null,
      currency: null,
    });
  });

  it("is null for an unknown status or no id", () => {
    expect(parseInvoiceReadback({ ...INVOICE_READBACK_COMPLETED, status: "completed" })).toBeNull();
    expect(parseInvoiceReadback({ ...INVOICE_READBACK_COMPLETED, id: undefined })).toBeNull();
  });
});

describe("readInvoice", () => {
  it("GETs /api/v2/invoices/{id} with the key in X-Api-Key and reads the fixture", async () => {
    const f = fakeFetch(200, INVOICE_READBACK_COMPLETED);
    const r = await readInvoice("7ea82675-4ded-4133-95a7-a6efbaf165cc", { apiKey: KEY, fetch: f });
    expect(r).toEqual({ kind: "ok", invoice: parseInvoiceReadback(INVOICE_READBACK_COMPLETED) });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://gate.lava.top/api/v2/invoices/7ea82675-4ded-4133-95a7-a6efbaf165cc");
    expect(init?.method).toBe("GET");
    expect((init?.headers as Record<string, string>)["X-Api-Key"]).toBe(KEY);
  });

  it("escapes the id into the path", async () => {
    const f = fakeFetch(404, {});
    await readInvoice("../v1/x?y", { apiKey: KEY, fetch: f });
    expect(f.mock.calls[0][0]).toBe("https://gate.lava.top/api/v2/invoices/..%2Fv1%2Fx%3Fy");
  });

  it("404 and 400 are not_found; 401, 5xx, bad JSON and an unreadable body are unavailable", async () => {
    expect(await readInvoice("i", { apiKey: KEY, fetch: fakeFetch(404, {}) })).toEqual({ kind: "not_found" });
    expect(await readInvoice("i", { apiKey: KEY, fetch: fakeFetch(400, {}) })).toEqual({ kind: "not_found" });
    expect(await readInvoice("i", { apiKey: KEY, fetch: fakeFetch(401, {}) })).toEqual({ kind: "unavailable", reason: "http_401" });
    expect(await readInvoice("i", { apiKey: KEY, fetch: fakeFetch(502, {}) })).toEqual({ kind: "unavailable", reason: "http_502" });
    expect(await readInvoice("i", { apiKey: KEY, fetch: fakeFetch(200, "not json") })).toEqual({ kind: "unavailable", reason: "bad_json" });
    expect(await readInvoice("i", { apiKey: KEY, fetch: fakeFetch(200, { id: "i" }) })).toEqual({ kind: "unavailable", reason: "unreadable" });
  });

  it("a network error or a timeout is unavailable, and the key is not in the result", async () => {
    const boom = vi.fn(async () => {
      throw new Error(`connect failed ${KEY}`);
    }) as unknown as typeof fetch;
    const r = await readInvoice("i", { apiKey: KEY, fetch: boom });
    expect(r).toEqual({ kind: "unavailable", reason: "network" });
    expect(JSON.stringify(r)).not.toContain(KEY);

    const slow = vi.fn(
      (_u: string | URL | Request, init?: RequestInit) =>
        new Promise<Response>((_res, rej) => init?.signal?.addEventListener("abort", () => rej(init.signal?.reason))),
    ) as unknown as typeof fetch;
    expect(await readInvoice("i", { apiKey: KEY, fetch: slow, timeoutMs: 10 })).toEqual({ kind: "unavailable", reason: "timeout" });
  });
});

describe("createInvoice", () => {
  it("POSTs the body to /api/v3/invoice and reads the fixture", async () => {
    const f = fakeFetch(201, INVOICE_CREATED);
    const body = buildInvoiceRequest({ email: "a@b.c", offerId: "o", currency: "EUR", returnUrl: "https://x" });
    const r = await createInvoice(body, { apiKey: KEY, fetch: f });
    expect(r).toEqual({ kind: "ok", invoiceId: INVOICE_CREATED.id, paymentUrl: INVOICE_CREATED.paymentUrl });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://gate.lava.top/api/v3/invoice");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual(body);
  });

  it("a refusal or an unreadable answer fails", async () => {
    const body = buildInvoiceRequest({ email: "a@b.c", offerId: "o", currency: "EUR", returnUrl: "https://x" });
    expect(await createInvoice(body, { apiKey: KEY, fetch: fakeFetch(404, { error: "x" }) })).toEqual({ kind: "failed", reason: "http_404" });
    expect(await createInvoice(body, { apiKey: KEY, fetch: fakeFetch(201, { id: "x" }) })).toEqual({ kind: "failed", reason: "unreadable" });
  });
});
