/**
 * PAY-007 (docs/decisions/0319): the daily lava reconcile covers a lost webhook. Against
 * scripts/lavaStub.ts and the local stack, no browser: the cron route over HTTP.
 *
 *   1. an order made two hours ago, paid at lava, whose webhook never came: the run applies it
 *      (the order is paid, the course opens with a 'purchase' entitlement)
 *   2. a second run changes nothing (the same order reads back as a match)
 *   3. an order lava completed at another amount: logged as a mismatch, the order stays pending
 *      and nothing opens
 *
 * The orders are inserted with the service role (created_at in the past; 131's guard trigger
 * runs on UPDATE only) and attached to stub invoices with attach_lava_invoice, the checkout's own
 * step. One engine only: nothing here renders. Skipped without the stub.
 */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { LOCAL_LAVA } from "../scripts/localPayments";

const BUYER = "pay006-buyer@example.com";
const STUB = process.env.E2E_LAVA_STUB;

test.skip(!STUB, "needs the lava stub that `npm run e2e` starts without --url");

function localAdmin(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url) || !key) throw new Error(`reconcile spec: not the local stack (${url})`);
  return createClient(url, key, { auth: { persistSession: false } });
}

type Outcome = { orderId: string; outcome: string };

test("a lost webhook is applied by the reconcile; a second run changes nothing; a mismatch opens nothing", async ({
  request,
}, info) => {
  test.skip(info.project.name !== "chromium-pixel", "API only: one engine is enough");
  const admin = localAdmin();

  const { data: users, error: usersErr } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (usersErr) throw usersErr;
  const buyer = users.users.find((u) => u.email === BUYER);
  if (!buyer) throw new Error(`${BUYER} is not seeded: run the local seed`);
  const course = await admin.from("courses").select("id").eq("slug", LOCAL_LAVA.courseSlug).single();
  if (course.error) throw course.error;
  const offer = await admin
    .from("course_offers")
    .select("id, amount_minor")
    .eq("course_id", course.data.id)
    .eq("currency", "EUR")
    .eq("active", true)
    .single();
  if (offer.error) throw offer.error;

  const reset = async () => {
    const open = await admin.from("payment_orders").select("id").eq("user_id", buyer.id).in("status", ["created", "pending"]);
    for (const o of open.data ?? []) await admin.rpc("close_payment_order", { p_order: o.id, p_status: "cancelled" });
    await admin
      .from("course_entitlements")
      .update({ revoked_at: new Date().toISOString() })
      .eq("user_id", buyer.id)
      .is("revoked_at", null);
  };

  const entitlement = async () =>
    (
      await admin
        .from("course_entitlements")
        .select("source, source_ref, revoked_at, granted_at")
        .eq("user_id", buyer.id)
        .eq("course_id", course.data.id)
        .maybeSingle()
    ).data;

  /** A pending order made two hours ago, attached to a fresh stub invoice; answers both ids. */
  const pendingOrder = async () => {
    const inv = await request.post(`${STUB}/api/v3/invoice`, {
      headers: { "X-Api-Key": LOCAL_LAVA.apiKey },
      data: {
        email: BUYER,
        offerId: LOCAL_LAVA.offerId,
        currency: "EUR",
        successful_return_url: "http://127.0.0.1/",
        failure_return_url: "http://127.0.0.1/",
        cancel_return_url: "http://127.0.0.1/",
      },
    });
    expect(inv.status()).toBe(201);
    const invoiceId = ((await inv.json()) as { id: string }).id;
    const ins = await admin
      .from("payment_orders")
      .insert({
        user_id: buyer.id,
        course_id: course.data.id,
        offer_id: offer.data.id,
        currency: "EUR",
        amount_minor: offer.data.amount_minor,
        receipt_email: BUYER,
        created_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      })
      .select("id")
      .single();
    if (ins.error) throw ins.error;
    const att = await admin.rpc("attach_lava_invoice", { p_order: ins.data.id, p_invoice_id: invoiceId });
    expect(att.data).toMatchObject({ ok: true });
    return { orderId: ins.data.id as string, invoiceId };
  };

  const run = async () => {
    const res = await request.get("/api/cron/lava-reconcile", { headers: { Authorization: `Bearer ${LOCAL_LAVA.cronSecret}` } });
    const body = (await res.json()) as { outcomes: Outcome[]; checked: number };
    console.log(`reconcile run: HTTP ${res.status()}, checked ${body.checked}`);
    return body;
  };
  const outcomeOf = (body: { outcomes: Outcome[] }, id: string) => body.outcomes.find((o) => o.orderId === id)?.outcome;
  const statusOf = async (id: string) => (await admin.from("payment_orders").select("status").eq("id", id).single()).data?.status;

  // The guard: no secret, no run.
  expect((await request.get("/api/cron/lava-reconcile")).status()).toBe(401);

  await reset();

  // 1. Paid at lava, no webhook.
  const lost = await pendingOrder();
  const paid = await request.post(`${STUB}/test/complete-silently/${lost.invoiceId}`);
  expect(paid.status()).toBe(200);
  expect(await statusOf(lost.orderId)).toBe("pending");
  const before = await entitlement();
  expect(before === null || before.revoked_at !== null).toBe(true);

  const first = await run();
  console.log(`order ${lost.orderId}: ${outcomeOf(first, lost.orderId)}`);
  expect(outcomeOf(first, lost.orderId)).toBe("applied");
  expect(await statusOf(lost.orderId)).toBe("paid");
  const opened = await entitlement();
  expect(opened).toMatchObject({ source: "purchase", source_ref: lost.orderId, revoked_at: null });

  // 2. A second run changes nothing.
  const second = await run();
  console.log(`order ${lost.orderId} again: ${outcomeOf(second, lost.orderId)}`);
  expect(outcomeOf(second, lost.orderId)).toBe("match");
  expect(await statusOf(lost.orderId)).toBe("paid");
  expect(await entitlement()).toEqual(opened);

  // 3. lava completed it at another amount: logged, nothing opens.
  await reset();
  const wrong = await pendingOrder();
  expect((await request.post(`${STUB}/test/complete-silently/${wrong.invoiceId}?amountMinor=100`)).status()).toBe(200);
  const third = await run();
  console.log(`order ${wrong.orderId}: ${outcomeOf(third, wrong.orderId)}`);
  expect(outcomeOf(third, wrong.orderId)).toBe("mismatch:amount");
  expect(await statusOf(wrong.orderId)).toBe("pending");
  expect((await entitlement())?.revoked_at).not.toBeNull();

  await reset();
});
