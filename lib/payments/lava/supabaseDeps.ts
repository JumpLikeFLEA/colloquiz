/**
 * The real deps of handleDelivery.ts (PAY-005, docs/decisions/0316): payment_events and the
 * service-role functions of migration 131 through a service-role client, and lava's read-back
 * through client.ts. Server-only: the caller passes lib/supabase/admin.ts's client and the keys.
 *
 * An RPC or query error is thrown (as its code only), which handleDelivery answers with 503 so
 * lava retries; a function's own {ok:false, error} is an outcome, returned as it is.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { readInvoice } from "./client";
import type { DeliveryDeps, RpcResult } from "./handleDelivery";

export function supabaseDeliveryDeps(
  admin: SupabaseClient,
  env: {
    secret: string | undefined;
    apiKey: string | undefined;
    fetch: typeof fetch;
    log: (code: string) => void;
    /** lava's API origin (origin.ts); omitted, lava's own. */
    origin?: string;
  },
): DeliveryDeps {
  const rpc = async (fn: string, args: Record<string, unknown>): Promise<RpcResult> => {
    const { data, error } = await admin.rpc(fn, args);
    if (error) throw new Error(`${fn}:${error.code ?? "error"}`);
    return (data ?? { ok: false, error: "no_result" }) as RpcResult;
  };

  return {
    secret: env.secret,
    log: env.log,

    storeEvent: async ({ dedupeKey, eventType, payload }) => {
      const ins = await admin
        .from("payment_events")
        .insert({ dedupe_key: dedupeKey, event_type: eventType, payload })
        .select("id")
        .single();
      if (!ins.error) return { id: ins.data.id as string, duplicate: false, processed: false };
      if (ins.error.code !== "23505") throw new Error(`payment_events insert:${ins.error.code}`);
      const prev = await admin.from("payment_events").select("id, processed_at").eq("dedupe_key", dedupeKey).single();
      if (prev.error) throw new Error(`payment_events read:${prev.error.code}`);
      return { id: prev.data.id as string, duplicate: true, processed: prev.data.processed_at !== null };
    },

    finishEvent: async (id, r) => {
      const patch: Record<string, unknown> = { outcome: r.outcome.slice(0, 200) };
      if (r.orderId) patch.order_id = r.orderId;
      if (r.processed) patch.processed_at = new Date().toISOString();
      const { error } = await admin.from("payment_events").update(patch).eq("id", id);
      if (error) throw new Error(`payment_events update:${error.code}`);
    },

    readInvoice: async (invoiceId) => {
      if (!env.apiKey) return { kind: "unavailable", reason: "no_api_key" };
      return readInvoice(invoiceId, { apiKey: env.apiKey, fetch: env.fetch, origin: env.origin });
    },

    findOrderByInvoice: async (invoiceId) => {
      const { data, error } = await admin.from("payment_orders").select("id").eq("lava_invoice_id", invoiceId).maybeSingle();
      if (error) throw new Error(`payment_orders read:${error.code}`);
      return (data?.id as string | undefined) ?? null;
    },

    recordPayment: (p) =>
      rpc("record_lava_payment", {
        p_invoice_id: p.invoiceId,
        p_contract_id: p.contractId,
        p_amount_minor: p.amountMinor,
        p_currency: p.currency,
      }),

    recordReversal: (p) =>
      rpc("record_lava_reversal", { p_ref: p.ref, p_kind: p.kind, p_amount_minor: p.amountMinor }),

    closeOrder: (orderId, status) => rpc("close_payment_order", { p_order: orderId, p_status: status }),
  };
}
