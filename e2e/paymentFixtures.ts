/**
 * The checkout specs' local-stack fixture access (PAY-006, PAY-011): the seeded buyer, reset to
 * "owns nothing" before each run, and a service-role client for the rows a spec arranges or
 * reads back. Local stack only: refuses any other URL.
 */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const BUYER = "pay006-buyer@example.com";

export function localAdmin(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url) || !key) throw new Error(`localAdmin: not the local stack (${url})`);
  return createClient(url, key, { auth: { persistSession: false } });
}

/**
 * Closes the buyer's open orders and revokes every entitlement a stopped run left behind, so
 * every run starts from "owns nothing". Answers the buyer's user id.
 */
export async function resetBuyer(): Promise<string> {
  const admin = localAdmin();
  const { data: users, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;
  const buyer = users.users.find((u) => u.email === BUYER);
  if (!buyer) throw new Error(`${BUYER} is not seeded: run the local seed (scripts/seed-local-fixtures.ts)`);
  const open = await admin.from("payment_orders").select("id").eq("user_id", buyer.id).in("status", ["created", "pending"]);
  for (const o of open.data ?? []) await admin.rpc("close_payment_order", { p_order: o.id, p_status: "cancelled" });
  await admin
    .from("course_entitlements")
    .update({ revoked_at: new Date().toISOString() })
    .eq("user_id", buyer.id)
    .is("revoked_at", null);
  return buyer.id;
}
