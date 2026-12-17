/**
 * PAY-006 (docs/decisions/0317): buying a course in the app, against scripts/lavaStub.ts (lava
 * has no sandbox). Both phone engines at 360px with touch, local stack fixtures:
 * `play-006-smoke` on sale in EUR and USD, and pay006-buyer, who owns nothing.
 *
 *   1. signed out, the paid lesson's "Buy the course" -> sign-in -> the buy page
 *   2. pay -> lava's page -> back to the buy page: the order is pending -> its return page waits
 *   3. cancel on lava -> the return page says it didn't go through -> "Try again"
 *   4. pay -> the return page says the course is open -> the paid lesson plays
 *   5. lava refunds -> the paid lesson is closed again, and the return page says so
 *
 * Every state is read from the page's data attribute (SQL's answer), and every page in the flow
 * prints `scrollWidth/innerWidth`. Skipped without the stub (`npm run e2e -- --url=...`).
 */

import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { PHONE_WIDTH } from "../playwright.config";
import { FIXTURE_PASSWORD } from "../scripts/fixtureSignIn";
import { LOCAL_LAVA } from "../scripts/localPayments";

const BUYER = "pay006-buyer@example.com";
const COURSE = `/courses/${LOCAL_LAVA.courseSlug}`;
const PAID_LESSON = `${COURSE}/paid-lesson`;
const STUB = process.env.E2E_LAVA_STUB;

test.use({ storageState: { cookies: [], origins: [] } });
test.skip(!STUB, "needs the lava stub that `npm run e2e` starts without --url");

/**
 * Closes the buyer's open orders and revokes a purchase a stopped run left behind, so every run
 * starts from "owns nothing". Local stack only: refuses any other URL.
 */
async function resetBuyer() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url) || !key) throw new Error(`resetBuyer: not the local stack (${url})`);
  const admin = createClient(url, key, { auth: { persistSession: false } });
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
}

async function width(page: Page, label: string) {
  const [scroll, inner] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  console.log(`${test.info().project.name} ${label}: scrollWidth/innerWidth ${scroll}/${inner}`);
  expect(inner).toBe(PHONE_WIDTH);
  expect(scroll).toBe(inner);
}

/** From the buy form to lava's page; answers the stub invoice id. */
async function submitBuy(page: Page): Promise<string> {
  await expect(page.locator("[data-checkout-state]")).toHaveAttribute("data-checkout-state", "form");
  await expect(page.locator("#checkout-email")).toHaveValue(BUYER);
  await page.getByRole("checkbox").check();
  // VIS-008 (0327): "Pay €5"; it only looks inactive until the box is ticked, never disabled.
  await page.getByRole("button", { name: /^Pay/ }).tap();
  await page.waitForURL((u) => u.origin === STUB && u.pathname.startsWith("/pay/"));
  return new URL(page.url()).pathname.split("/")[2];
}

test("buy, pay, return, open the lesson; refund, lose access", async ({ page, request }) => {
  await resetBuyer();

  // 1. Signed out on the paid lesson: the card leads to the checkout through the sign-in.
  await page.goto(PAID_LESSON, { waitUntil: "networkidle" });
  await expect(page.locator("[data-access]")).toHaveAttribute("data-access", "needs_entitlement");
  await width(page, "paid lesson, signed out");
  await page.getByTestId("lesson-buy").tap();
  await page.waitForURL((u) => u.pathname === "/login" && u.searchParams.get("next") === `${COURSE}/buy`);
  await page.waitForLoadState("networkidle");
  await page.fill("#email", BUYER);
  await page.fill("#password", FIXTURE_PASSWORD);
  await page.click("button[type=submit]");
  await page.waitForURL((u) => u.pathname === `${COURSE}/buy`);
  await width(page, "buy page, form");
  // Both currencies, EUR first and chosen: no x-vercel-ip-country locally, so no preference
  // (VIS-008, 0327; the positive control for the country preselection).
  await expect(page.getByRole("radio")).toHaveCount(2);
  await expect(page.getByRole("radio").first()).toBeChecked();
  // The price and the button follow the checked radio through CSS :has(), no client JS.
  const form = page.locator("form.checkout-form");
  const shownPrice = () => form.locator(".marker [data-offer]:visible").innerText();
  const eurPrice = await shownPrice();
  await expect(form.getByRole("button", { name: /^Pay/ })).toHaveAccessibleName(`Pay ${eurPrice}`);
  await page.getByRole("radio").nth(1).check();
  await expect(form.locator(".marker [data-offer]:visible")).not.toHaveText(eurPrice);
  const usdPrice = await shownPrice();
  expect(usdPrice).toMatch(/^\$/);
  await expect(form.getByRole("button", { name: /^Pay/ })).toHaveAccessibleName(`Pay ${usdPrice}`);
  await page.getByRole("radio").first().check();
  // The Russian-cards note is gone (VIS-008).
  await expect(page.getByText("Cards issued in Russia")).toHaveCount(0);

  // 2. Leave lava's page without paying: the order waits, and a second checkout is not made.
  const abandoned = await submitBuy(page);
  await page.goto(`${COURSE}/buy`, { waitUntil: "networkidle" });
  await expect(page.locator("[data-checkout-state]")).toHaveAttribute("data-checkout-state", "pending");
  await width(page, "buy page, payment in progress");
  await page.getByRole("link", { name: "See its status" }).tap();
  await expect(page.locator("[data-purchase-state]")).toHaveAttribute("data-purchase-state", "pending");
  await width(page, "return page, pending");
  const pendingReturn = page.url();

  // 3. Cancel it on lava: our page reads the order, now failed, and offers to try again.
  await page.goto(`${STUB}/pay/${abandoned}`);
  await page.getByRole("button", { name: "Cancel" }).tap();
  await page.waitForURL(pendingReturn);
  await expect(page.locator("[data-purchase-state]")).toHaveAttribute("data-purchase-state", "failed");
  await width(page, "return page, failed");
  await page.getByRole("link", { name: "Try again" }).tap();
  await page.waitForURL((u) => u.pathname === `${COURSE}/buy`);

  // 4. Pay: back on our return page, the course is open, and the paid lesson plays.
  const paid = await submitBuy(page);
  await page.getByRole("button", { name: "Pay" }).tap();
  await page.waitForURL((u) => u.pathname === `${COURSE}/purchase`);
  await expect(page.locator("[data-purchase-state]")).toHaveAttribute("data-purchase-state", "paid");
  await width(page, "return page, paid");
  const paidReturn = page.url();
  await page.goto(PAID_LESSON, { waitUntil: "networkidle" });
  await expect(page.locator("[data-access]")).toHaveCount(0);
  // The player: the lesson's exercise and its Check button.
  await expect(page.getByRole("radio", { name: "Cat" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Check" })).toBeVisible();
  await width(page, "paid lesson, bought");
  // The course page no longer offers to buy it.
  await page.goto(COURSE, { waitUntil: "networkidle" });
  await expect(page.getByTestId("course-buy")).toHaveCount(0);

  // 5. lava refunds it: access closes, and the return page says why.
  const refund = await request.post(`${STUB}/test/refund/${paid}`);
  expect(await refund.json()).toMatchObject({ status: 200 });
  await page.goto(PAID_LESSON, { waitUntil: "networkidle" });
  await expect(page.locator("[data-access]")).toHaveAttribute("data-access", "needs_entitlement");
  await page.goto(paidReturn, { waitUntil: "networkidle" });
  await expect(page.locator("[data-purchase-state]")).toHaveAttribute("data-purchase-state", "reversed");
  await width(page, "return page, refunded");
  await page.goto(COURSE, { waitUntil: "networkidle" });
  await expect(page.getByTestId("course-buy")).toHaveCount(1);
  await width(page, "course page, buy link");
});
