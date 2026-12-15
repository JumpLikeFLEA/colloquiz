/**
 * The real deps of reconcile.ts (PAY-007, docs/decisions/0319): payment_orders and migration 131's
 * service-role functions through a service-role client, lava's read-back through client.ts.
 * Server-only: the cron route passes lib/supabase/admin.ts's client and the keys.
 *
 * A query or RPC error is thrown as its code only; reconcile.ts counts it as `error` for that
 * order and moves on, and the next day's run tries again.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { readInvoice } from "./lava/client";
import type { RpcResult } from "./lava/handleDelivery";
import type { ReconcileDeps, ReconcileOrder } from "./reconcile";

type OrderRow = {
  id: string;
  status: string;
  lava_invoice_id: string | null;
  amount_minor: number;
  currency: string;
  created_at: string;
};

const COLUMNS = "id, status, lava_invoice_id, amount_minor, currency, created_at";

function toOrder(r: OrderRow): ReconcileOrder {
  return {
    id: r.id,
    status: r.status === "paid" ? "paid" : "pending",
    invoiceId: r.lava_invoice_id,
    amountMinor: r.amount_minor,
    currency: r.currency,
    createdAt: r.created_at,
  };
}

export function supabaseReconcileDeps(
  admin: SupabaseClient,
  env: {
    apiKey: string | undefined;
    fetch: typeof fetch;
    log: (code: string, orderId: string) => void;
    origin?: string;
  },
): ReconcileDeps {
  const rpc = async (fn: string, args: Record<string, unknown>): Promise<RpcResult> => {
    const { data, error } = await admin.rpc(fn, args);
    if (error) throw new Error(`${fn}:${error.code ?? "error"}`);
    return (data ?? { ok: false, error: "no_result" }) as RpcResult;
  };

  return {
    log: env.log,

    listOrders: async ({ pendingBefore, paidSince, limit }) => {
      const [pending, paid] = await Promise.all([
        admin
          .from("payment_orders")
          .select(COLUMNS)
          .eq("status", "pending")
          .lte("created_at", pendingBefore.toISOString())
          .order("created_at", { ascending: true })
          .limit(limit),
        admin
          .from("payment_orders")
          .select(COLUMNS)
          .eq("status", "paid")
          .gte("paid_at", paidSince.toISOString())
          .order("created_at", { ascending: true })
          .limit(limit),
      ]);
      if (pending.error) throw new Error(`payment_orders pending:${pending.error.code}`);
      if (paid.error) throw new Error(`payment_orders paid:${paid.error.code}`);
      // Pending first: those can still open a course; paid ones are only checked.
      return [...(pending.data as OrderRow[]), ...(paid.data as OrderRow[])].slice(0, limit).map(toOrder);
    },

    readInvoice: async (invoiceId) => {
      if (!env.apiKey) return { kind: "unavailable", reason: "no_api_key" };
      return readInvoice(invoiceId, { apiKey: env.apiKey, fetch: env.fetch, origin: env.origin });
    },

    recordPayment: (p) =>
      rpc("record_lava_payment", {
        p_invoice_id: p.invoiceId,
        p_contract_id: p.contractId,
        p_amount_minor: p.amountMinor,
        p_currency: p.currency,
      }),

    closeOrder: (orderId, status) => rpc("close_payment_order", { p_order: orderId, p_status: status }),
  };
}
