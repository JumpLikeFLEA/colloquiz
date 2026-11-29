/**
 * docs/decisions/0267: a lesson opened from another lesson starts at the top, signed out and signed
 * in, in both phone engines. The signed-out run is the control: its tree never had the
 * `display: contents` scope that hid the page from Next's scroll handler.
 */

import { expect, test, type Page } from "@playwright/test";
import { storageStatePath } from "./fixtures";

const FROM = "/courses/future-imperfect/true-or-false";
const TO = "/courses/future-imperfect/applied-practice";

async function openFromSheet(page: Page, label: string) {
  await page.goto(FROM, { waitUntil: "networkidle" });
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const before = await page.evaluate(() => window.scrollY);
  expect(before, "the lesson is long enough to be scrolled").toBeGreaterThan(500);
  await page.getByRole("button", { name: "Contents" }).click();
  await page.getByRole("navigation", { name: "Lesson contents" }).locator(`a[href="${TO}"]`).click();
  await page.waitForURL(`**${TO}`);
  await expect(page.getByRole("progressbar")).toBeVisible();
  await page.waitForTimeout(500);
  const after = await page.evaluate(() => window.scrollY);
  console.log(`[${test.info().project.name}] ${label}: scrollY ${before} -> ${after}`);
  expect(after, `${label}: the new lesson starts at the top`).toBe(0);
}

test("signed out: another lesson from the sheet opens at the top", async ({ page }) => {
  await openFromSheet(page, "signed out");
});

test.describe("signed in as prog002-learner", () => {
  test.use({ storageState: storageStatePath("prog002") });
  test("another lesson from the sheet opens at the top", async ({ page }) => {
    await openFromSheet(page, "signed in");
  });
});
