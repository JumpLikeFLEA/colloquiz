/**
 * The real deps of checkoutFlow.ts (PAY-006, docs/decisions/0317): migration 131's functions
 * through a service-role client, and lava's invoice API through lava/client.ts. Server-only:
 * the route passes lib/supabase/admin.ts's client and the key.
 *
 * The course is looked up by slug among PUBLISHED SELF-PACED courses only: a cohort course is
 * sold through its runs, not here (0317 Decision 3), so its slug finds nothing (`no_offer`).
 * A bundle (PAY-011, migration 145) is looked up by its slug alone; whether it can be sold is
 * create_bundle_payment_order's call (_bundle_state, 0355 Decision 6).
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { createInvoice } from "./lava/client";
import type { CheckoutDeps } from "./checkoutFlow";

export function supabaseCheckoutDeps(
  admin: SupabaseClient,
  env: { apiKey: string | undefined; origin: string; fetch: typeof fetch; log: (code: string) => void },
): CheckoutDeps {
  return {
    log: env.log,

    findProductId: async (product) => {
      if (product.kind === "bundle") {
        // Active or not: create_bundle_payment_order answers bundle_unavailable for an
        // inactive one, which the buyer sees as no_offer.
        const { data, error } = await admin.from("course_bundles").select("id").eq("slug", product.slug).maybeSingle();
        if (error) throw new Error(`course_bundles read:${error.code}`);
        return (data?.id as string | undefined) ?? null;
      }
      const { data, error } = await admin
        .from("courses")
        .select("id")
        .eq("slug", product.slug)
        .eq("status", "published")
        .eq("format", "self_paced")
        .maybeSingle();
      if (error) throw new Error(`courses read:${error.code}`);
      return (data?.id as string | undefined) ?? null;
    },

    createOrder: async ({ userId, product, currency, email }) => {
      const fn = product.kind === "bundle" ? "create_bundle_payment_order" : "create_payment_order";
      const { data, error } = await admin.rpc(
        fn,
        product.kind === "bundle"
          ? { p_user: userId, p_bundle: product.id, p_currency: currency, p_email: email }
          : { p_user: userId, p_course: product.id, p_currency: currency, p_email: email },
      );
      if (error) throw new Error(`${fn}:${error.code}`);
      return data;
    },

    createInvoice: async (body) => {
      if (!env.apiKey) return { kind: "failed", reason: "no_api_key" };
      return createInvoice(body, { apiKey: env.apiKey, fetch: env.fetch, origin: env.origin });
    },

    attachInvoice: async (orderId, invoiceId) => {
      const { data, error } = await admin.rpc("attach_lava_invoice", { p_order: orderId, p_invoice_id: invoiceId });
      if (error) throw new Error(`attach_lava_invoice:${error.code}`);
      return { ok: (data as { ok?: boolean } | null)?.ok === true };
    },

    closeOrder: async (orderId) => {
      const { error } = await admin.rpc("close_payment_order", { p_order: orderId, p_status: "cancelled" });
      if (error) throw new Error(`close_payment_order:${error.code}`);
    },
  };
}
