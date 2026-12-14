/**
 * lava.top webhook deliveries (PAY-005, docs/decisions/0316): who may send one, what it says,
 * and the key that makes a redelivery a duplicate. Pure; the route and handleDelivery.ts do the
 * I/O.
 *
 * Field names are lava's published OpenAPI document, version 1.23.8 (fetched 2026-12-14; the
 * examples are in ./fixtures.ts): schema `PurchaseWebhookLog` for the flat camelCase payment
 * events, and the examples `refund_success_webhook_payload` and
 * `chargeback_initiated_webhook_payload` for the wrapped snake_case reversals.
 */

import { createHash, timingSafeEqual } from "node:crypto";

/**
 * True only when the delivery carries the configured secret, either as `X-Api-Key` (the option
 * the owner chose in lava's cabinet, OPS-056) or as Basic credentials whose decoded
 * `login:password` equals it (lava's other option, `BasicWebhookAuth`). Both sides are hashed
 * before the constant-time compare, so neither the content nor the length leaks. An unset or
 * empty secret refuses everything.
 */
export function isAuthorizedDelivery(
  headers: { apiKey: string | null; authorization: string | null },
  secret: string | undefined,
): boolean {
  if (!secret) return false;
  const candidates: string[] = [];
  if (headers.apiKey) candidates.push(headers.apiKey);
  const basic = /^Basic\s+([A-Za-z0-9+/=]+)\s*$/i.exec(headers.authorization ?? "");
  if (basic) candidates.push(Buffer.from(basic[1], "base64").toString("utf8"));
  const want = sha256(secret);
  let ok = false;
  for (const c of candidates) {
    // No early exit: every candidate is compared.
    if (timingSafeEqual(sha256(c), want)) ok = true;
  }
  return ok;
}

function sha256(s: string): Buffer {
  return createHash("sha256").update(s, "utf8").digest();
}

/**
 * lava's decimal amount (`40254.19`) as integer minor units (`4025419`), the unit
 * payment_orders stores (0315 Decision 1). Null for anything that is not a non-negative amount
 * with at most two decimals that fits a Postgres INTEGER. A numeric string is accepted too.
 */
export function toMinorUnits(amount: unknown): number | null {
  let n: number;
  if (typeof amount === "number") n = amount;
  else if (typeof amount === "string" && /^\d+(\.\d+)?$/.test(amount.trim())) n = Number(amount.trim());
  else return null;
  if (!Number.isFinite(n) || n < 0) return null;
  const minor = Math.round(n * 100);
  // 40254.19 * 100 is 4025418.9999999995 in floating point: within a millionth of a cent is
  // two decimals; 1.005 is not.
  if (Math.abs(n * 100 - minor) > 1e-6) return null;
  if (minor > 2_147_483_647) return null;
  return minor;
}

export type ReversalKind = "refund_full" | "refund_partial" | "chargeback";

export type LavaEvent =
  | { kind: "payment_success"; contractId: string }
  | { kind: "payment_failed"; contractId: string }
  | { kind: "reversal"; reversalKind: ReversalKind; parentInvoiceId: string; amountMinor: number | null }
  /** A known event this product does not act on (subscriptions), or one lava added later. */
  | { kind: "ignored" }
  /** A handled event type whose payload lacks what acting on it needs. */
  | { kind: "invalid"; reason: string };

export type ParsedDelivery = {
  /** lava's event type as sent, or "unknown"; at most 100 characters. */
  eventType: string;
  /** Unique per delivery content; a redelivery yields the same key. */
  dedupeKey: string;
  event: LavaEvent;
};

const MAX_ID = 200;

function str(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t.length > 0 && t.length <= MAX_ID ? t : null;
}

function obj(v: unknown): Record<string, unknown> | null {
  return v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

/**
 * One delivery, either shape. `rawBody` is the exact text received: an event with neither an
 * `event_id` nor a `contractId` is keyed by its hash, so an unknown event still dedupes.
 *
 * Dedupe key (lava plan, "Webhook handling in detail" step 3): `event:<event_id>` when the
 * wrapped shape carries one, else `contract:<contractId>:<eventType>`, else `body:<sha256>`.
 * The prefixes keep the spaces apart: lava's refund example reuses a payment example's
 * contractId as its event_id.
 */
export function parseDelivery(body: unknown, rawBody: string): ParsedDelivery {
  const b = obj(body) ?? {};
  const wrappedType = str(b.event_type);
  const flatType = str(b.eventType);
  const eventType = (wrappedType ?? flatType ?? "unknown").slice(0, 100);
  const eventId = str(b.event_id);
  const contractId = str(b.contractId);

  const dedupeKey = eventId
    ? `event:${eventId}`
    : contractId && flatType
      ? `contract:${contractId}:${flatType}`
      : `body:${createHash("sha256").update(rawBody, "utf8").digest("hex")}`;

  return { eventType, dedupeKey, event: readEvent(eventType, b, contractId) };
}

function readEvent(eventType: string, b: Record<string, unknown>, contractId: string | null): LavaEvent {
  switch (eventType) {
    case "payment.success":
      return contractId ? { kind: "payment_success", contractId } : { kind: "invalid", reason: "no_contract_id" };
    case "payment.failed":
      return contractId ? { kind: "payment_failed", contractId } : { kind: "invalid", reason: "no_contract_id" };
    case "refund.success":
    case "chargeback.initiated": {
      const data = obj(b.data);
      const parent = str(data?.parent_invoice_id);
      if (!parent) return { kind: "invalid", reason: "no_parent_invoice_id" };
      let reversalKind: ReversalKind;
      if (eventType === "chargeback.initiated") reversalKind = "chargeback";
      else if (data?.refund_type === "full") reversalKind = "refund_full";
      else if (data?.refund_type === "partial") reversalKind = "refund_partial";
      else return { kind: "invalid", reason: "unknown_refund_type" };
      return { kind: "reversal", reversalKind, parentInvoiceId: parent, amountMinor: toMinorUnits(data?.amount) };
    }
    default:
      return { kind: "ignored" };
  }
}
