/**
 * lava.top's invoice API (PAY-005, docs/decisions/0316): building the create-invoice request,
 * reading its answer, and reading an invoice back. The network calls take `fetch` and the key as
 * arguments, so tests run them against fixtures (./fixtures.ts) and nothing here reads env.
 *
 * Endpoints and field names are lava's published OpenAPI document, version 1.23.8 (fetched
 * 2026-12-14): POST /api/v3/invoice (`CreateInvoiceV3Request` -> `InvoicePaymentParamsResponse`)
 * and GET /api/v2/invoices/{id} (-> `InvoiceResponseV3`), both authenticated by `X-Api-Key`.
 * The API key is sent only in that header and never appears in a returned value or an error.
 */

import { toMinorUnits } from "./webhook";

export const LAVA_API_ORIGIN = "https://gate.lava.top";

/** lava must answer a webhook within 10 s (OPS-056); the read-back gets at most 5 of them. */
export const LAVA_READBACK_TIMEOUT_MS = 5000;

export type OfferCurrency = "EUR" | "USD";

export type InvoiceRequest = {
  email: string;
  offerId: string;
  currency: OfferCurrency;
  successful_return_url: string;
  failure_return_url: string;
  cancel_return_url: string;
  buyerLanguage?: "RU" | "EN";
};

/** The body of POST /api/v3/invoice. Return URLs carry our order id (lava plan, "Checkout UX"). */
export function buildInvoiceRequest(input: {
  email: string;
  offerId: string;
  currency: OfferCurrency;
  returnUrl: string;
  buyerLanguage?: "RU" | "EN";
}): InvoiceRequest {
  const body: InvoiceRequest = {
    email: input.email.trim(),
    offerId: input.offerId,
    currency: input.currency,
    successful_return_url: input.returnUrl,
    failure_return_url: input.returnUrl,
    cancel_return_url: input.returnUrl,
  };
  if (input.buyerLanguage) body.buyerLanguage = input.buyerLanguage;
  return body;
}

const LOOPBACK_HTTP = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//;

/**
 * The invoice id to attach to the order and the page to send the buyer to; null if unreadable.
 * The page must be https, except that a loopback http page is accepted from a loopback API
 * (`allowLoopbackHttp`): the local stub (scripts/lavaStub.ts, 0317), never lava.
 */
export function parseInvoiceCreated(
  json: unknown,
  opts: { allowLoopbackHttp?: boolean } = {},
): { invoiceId: string; paymentUrl: string } | null {
  const o = asObject(json);
  const invoiceId = asId(o?.id);
  const raw = typeof o?.paymentUrl === "string" ? o.paymentUrl : "";
  const paymentUrl = /^https:\/\//.test(raw) || (opts.allowLoopbackHttp && LOOPBACK_HTTP.test(raw)) ? raw : null;
  return invoiceId && paymentUrl ? { invoiceId, paymentUrl } : null;
}

export type InvoiceStatus = "NEW" | "IN_PROGRESS" | "COMPLETED" | "FAILED";

export type InvoiceReadback = {
  id: string;
  status: InvoiceStatus;
  /** receipt.amount in minor units; null when lava sent none or an unreadable one. */
  amountMinor: number | null;
  /** receipt.currency; null when absent or not one lava lists. */
  currency: "EUR" | "USD" | "RUB" | null;
};

/** `InvoiceResponseV3` as far as the webhook needs it; null when the id or status is unreadable. */
export function parseInvoiceReadback(json: unknown): InvoiceReadback | null {
  const o = asObject(json);
  const id = asId(o?.id);
  const status = o?.status;
  if (!id || (status !== "NEW" && status !== "IN_PROGRESS" && status !== "COMPLETED" && status !== "FAILED")) {
    return null;
  }
  const receipt = asObject(o?.receipt);
  const cur = receipt?.currency;
  return {
    id,
    status,
    amountMinor: toMinorUnits(receipt?.amount),
    currency: cur === "EUR" || cur === "USD" || cur === "RUB" ? cur : null,
  };
}

export type ReadInvoiceResult =
  | { kind: "ok"; invoice: InvoiceReadback }
  /** lava says there is no such invoice (404) or refuses the id (400): permanent. */
  | { kind: "not_found" }
  /** Network error, timeout, 5xx, an auth failure or an unreadable 200: worth a retry. */
  | { kind: "unavailable"; reason: string };

export async function readInvoice(
  invoiceId: string,
  opts: { apiKey: string; fetch: typeof fetch; origin?: string; timeoutMs?: number },
): Promise<ReadInvoiceResult> {
  const url = `${opts.origin ?? LAVA_API_ORIGIN}/api/v2/invoices/${encodeURIComponent(invoiceId)}`;
  let res: Response;
  try {
    res = await opts.fetch(url, {
      method: "GET",
      headers: { "X-Api-Key": opts.apiKey, Accept: "application/json" },
      signal: AbortSignal.timeout(opts.timeoutMs ?? LAVA_READBACK_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (e) {
    return { kind: "unavailable", reason: e instanceof Error && e.name === "TimeoutError" ? "timeout" : "network" };
  }
  if (res.status === 404 || res.status === 400) return { kind: "not_found" };
  if (!res.ok) return { kind: "unavailable", reason: `http_${res.status}` };
  let json: unknown;
  try {
    json = await res.json();
  } catch {
    return { kind: "unavailable", reason: "bad_json" };
  }
  const invoice = parseInvoiceReadback(json);
  return invoice ? { kind: "ok", invoice } : { kind: "unavailable", reason: "unreadable" };
}

export type CreateInvoiceResult =
  | { kind: "ok"; invoiceId: string; paymentUrl: string }
  | { kind: "failed"; reason: string };

/** POST /api/v3/invoice. For the checkout route (PAY-006). */
export async function createInvoice(
  body: InvoiceRequest,
  opts: { apiKey: string; fetch: typeof fetch; origin?: string; timeoutMs?: number },
): Promise<CreateInvoiceResult> {
  let res: Response;
  try {
    res = await opts.fetch(`${opts.origin ?? LAVA_API_ORIGIN}/api/v3/invoice`, {
      method: "POST",
      headers: { "X-Api-Key": opts.apiKey, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 8000),
      cache: "no-store",
    });
  } catch (e) {
    return { kind: "failed", reason: e instanceof Error && e.name === "TimeoutError" ? "timeout" : "network" };
  }
  if (!res.ok) return { kind: "failed", reason: `http_${res.status}` };
  let json: unknown;
  try {
    json = await res.json();
  } catch {
    return { kind: "failed", reason: "bad_json" };
  }
  const created = parseInvoiceCreated(json, { allowLoopbackHttp: LOOPBACK_HTTP.test(`${opts.origin ?? LAVA_API_ORIGIN}/`) });
  return created ? { kind: "ok", ...created } : { kind: "failed", reason: "unreadable" };
}

function asObject(v: unknown): Record<string, unknown> | null {
  return v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function asId(v: unknown): string | null {
  return typeof v === "string" && v.trim().length > 0 && v.length <= 200 ? v.trim() : null;
}
