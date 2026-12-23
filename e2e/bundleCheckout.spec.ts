/**
 * PAY-011 (docs/decisions/0355): buying a bundle in the app, against scripts/lavaStub.ts. Both
 * phone engines at 360px with touch, local stack fixtures: `local-package` (the paid course and
 * future-imperfect), priced for owned count 0 and 1, and pay006-buyer, who owns nothing.
 *
 *   1. signed out, the bundle's buy page -> sign-in -> the buy page at the full price
 *   2. an admin grants the paid course -> the price drops to the owned-count-1 offer, and the
 *      granted course is marked as already the buyer's
 *   3. pay -> the return page says the package is open; the bundle opened only the course not
 *      owned, and left the grant exactly as it was (0355 Decision 2)
 *   4. the buy page now says every course is open
 *   5. lava refunds it: the bundle's course closes, the grant stays, the return page says so
 *
 * States are read from data attributes (SQL's answer) and the database; every page in the flow
 * prints `scrollWidth/innerWidth`. Skipped without the stub (`npm run e2e -- --url=...`).
 */

import { expect, test, type Page } from "@playwright/test";
import { PHONE_WIDTH } from "../playwright.config";
import { FIXTURE_PASSWORD } from "../scripts/fixtureSignIn";
import { LOCAL_LAVA } from "../scripts/localPayments";
import { BUYER, localAdmin, resetBuyer } from "./paymentFixtures";

const BUY = `/packages/${LOCAL_LAVA.bundle.slug}/buy`;
const PURCHASE = `/packages/${LOCAL_LAVA.bundle.slug}/purchase`;
const STUB = process.env.E2E_LAVA_STUB;

test.use({ storageState: { cookies: [], origins: [] } });
test.skip(!STUB, "needs the lava stub that `npm run e2e` starts without --url");

async function width(page: Page, label: string) {
  const [scroll, inner] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  console.log(`${test.info().project.name} ${label}: scrollWidth/innerWidth ${scroll}/${inner}`);
  expect(inner).toBe(PHONE_WIDTH);
  expect(scroll).toBe(inner);
}

async function courseIds() {
  const admin = localAdmin();
  const { data, error } = await admin.from("courses").select("id, slug").in("slug", [LOCAL_LAVA.courseSlug, "future-imperfect"]);
  if (error) throw error;
  const by = new Map((data ?? []).map((c) => [c.slug as string, c.id as string]));
  return { paid: by.get(LOCAL_LAVA.courseSlug)!, other: by.get("future-imperfect")! };
}

async function activeRows(userId: string) {
  const { data, error } = await localAdmin()
    .from("course_entitlements")
    .select("course_id, source, source_ref")
    .eq("user_id", userId)
    .is("revoked_at", null);
  if (error) throw error;
  return data ?? [];
}

test("bundle: full price, credit after a grant, pay, open only what's missing; refund keeps the grant", async ({ page, request }) => {
  const buyerId = await resetBuyer();
  const ids = await courseIds();
  const euro = (minor: number) => `€${minor / 100}`;

  // 1. Signed out: the buy page sends the buyer through the sign-in and back.
  await page.goto(BUY);
  await page.waitForURL((u) => u.pathname === "/login" && u.searchParams.get("next") === BUY);
  await page.waitForLoadState("networkidle");
  await page.fill("#email", BUYER);
  await page.fill("#password", FIXTURE_PASSWORD);
  await page.click("button[type=submit]");
  await page.waitForURL((u) => u.pathname === BUY);
  await expect(page.locator("[data-checkout-state]")).toHaveAttribute("data-checkout-state", "form");
  const form = page.locator("form.checkout-form");
  await expect(form.locator(".marker [data-offer]:visible")).toHaveText(euro(LOCAL_LAVA.bundle.offers[0].EUR));
  await expect(page.locator("[data-bundle-courses] li")).toHaveCount(2);
  await expect(page.getByText("already yours")).toHaveCount(0);
  await width(page, "bundle buy page, owns none");

  // 2. A grant counts as owned (0355, owner's rule): the owned-count-1 offer, the course marked.
  const grant = await localAdmin()
    .from("course_entitlements")
    .upsert(
      { user_id: buyerId, course_id: ids.paid, source: "grant", source_ref: "e2e", revoked_at: null },
      { onConflict: "user_id,course_id" },
    );
  if (grant.error) throw grant.error;
  await page.reload({ waitUntil: "networkidle" });
  await expect(form.locator(".marker [data-offer]:visible")).toHaveText(euro(LOCAL_LAVA.bundle.offers[1].EUR));
  await expect(page.getByText("already yours")).toHaveCount(1);
  await width(page, "bundle buy page, owns one");

  // 3. Pay: the return page says the package is open; one new row, the grant untouched.
  await expect(page.locator("#checkout-email")).toHaveValue(BUYER);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /^Pay/ }).tap();
  await page.waitForURL((u) => u.origin === STUB && u.pathname.startsWith("/pay/"));
  const invoice = new URL(page.url()).pathname.split("/")[2];
  await page.getByRole("button", { name: "Pay" }).tap();
  await page.waitForURL((u) => u.pathname === PURCHASE);
  await expect(page.locator("[data-purchase-state]")).toHaveAttribute("data-purchase-state", "paid");
  await width(page, "bundle return page, paid");
  const paidReturn = page.url();
  const orderId = new URL(paidReturn).searchParams.get("order");
  const rows = await activeRows(buyerId);
  expect(rows).toHaveLength(2);
  expect(rows).toContainEqual({ course_id: ids.paid, source: "grant", source_ref: "e2e" });
  expect(rows).toContainEqual({ course_id: ids.other, source: "purchase", source_ref: orderId });

  // 4. Nothing left to buy: the buy page says so.
  await page.goto(BUY, { waitUntil: "networkidle" });
  await expect(page.locator("[data-checkout-state]")).toHaveAttribute("data-checkout-state", "open");
  await width(page, "bundle buy page, owns all");

  // 5. lava refunds it: the bundle's row closes, the grant stays.
  const refund = await request.post(`${STUB}/test/refund/${invoice}`);
  expect(await refund.json()).toMatchObject({ status: 200 });
  expect(await activeRows(buyerId)).toEqual([{ course_id: ids.paid, source: "grant", source_ref: "e2e" }]);
  await page.goto(paidReturn, { waitUntil: "networkidle" });
  await expect(page.locator("[data-purchase-state]")).toHaveAttribute("data-purchase-state", "reversed");
  await width(page, "bundle return page, refunded");

  await resetBuyer();
});
