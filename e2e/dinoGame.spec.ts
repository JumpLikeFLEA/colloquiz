/**
 * docs/decisions/0278: the secret dino game at /dino and its door on the landing (0277 step 7),
 * anonymous, on both phone engines at 360px with touch. Needs signature phrases in the local data
 * (scripts/seed-local-fixtures.ts `seedCoursePhrases`: future-imperfect's three), so the pool is not
 * empty and the landing draws the talking dino.
 */

import { expect, test, type Page } from "@playwright/test";
import { PHONE_WIDTH } from "../playwright.config";

test.use({ storageState: { cookies: [], origins: [] } });

async function measure(page: Page, label: string) {
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  console.log(`[${test.info().project.name}] ${label}: scrollWidth/innerWidth ${m.sw}/${m.iw}`);
  expect(m.sw, `${label} scrolls sideways`).toBeLessThanOrEqual(PHONE_WIDTH);
}

/** The running dino's height above the field's bottom, from its inline `bottom`. */
async function dinoBottom(page: Page): Promise<number> {
  return page.evaluate(() => {
    const el = [...document.querySelectorAll<HTMLElement>("main button span")].find((s) => s.style.left === "70px");
    return el ? parseFloat(el.style.bottom) : NaN;
  });
}

test("three presses of the landing's dino show the secret link; two do not", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const dino = page.getByRole("button", { name: "Next phrase" });
  const secret = page.getByRole("link", { name: /secret game/ });

  await dino.click();
  await dino.click();
  await expect(secret).toHaveCount(0);
  await dino.click();
  await expect(secret).toBeVisible();
  await expect(secret).toHaveAttribute("href", "/dino");
  await measure(page, "landing with the secret link");

  await secret.click();
  await expect(page).toHaveURL(/\/dino$/);
  await expect(page.getByRole("heading", { level: 1, name: "The dino learns to talk" })).toBeVisible();
});

test("a run: Start, a jump, a crash, the end card; Play again starts another", async ({ page }) => {
  await page.goto("/dino", { waitUntil: "networkidle" });
  await expect(page.getByText("Help the dino talk?")).toBeVisible();
  await measure(page, "/dino ready");

  await page.getByRole("button", { name: "Start" }).click();
  const field = page.getByRole("button", { name: /^Game field/ });
  await expect(field).toBeFocused();

  expect(await dinoBottom(page)).toBe(40);
  await page.keyboard.press("Space");
  await expect.poll(() => dinoBottom(page)).toBeGreaterThan(60);
  // Nobody jumps again: the next hesitation or pause ends the run within a few seconds.
  const title = page.getByRole("heading", { level: 2, name: /^The dino said \d+ phrases?!$/ });
  await expect(title).toBeVisible({ timeout: 15_000 });
  await expect(title).toBeFocused();
  await measure(page, "/dino over");

  // The end card stays: a key press on it, or a tap on the field, does not restart.
  await page.keyboard.press("Space");
  await expect(title).toBeVisible();

  await page.getByRole("button", { name: "Play again" }).click();
  await expect(title).toHaveCount(0);
  await expect(field).toBeFocused();
  await expect(page.getByRole("link", { name: "Find a course →" })).toHaveCount(0);
});

test("the best score is read from this device", async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem("alina.dino.best.v1", "7"));
  await page.goto("/dino", { waitUntil: "networkidle" });
  await expect(page.locator("dl").getByText("best").locator("..")).toContainText("7");
});

test("the saved Russian choice gives Russian copy and the right plural", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "colloquiz_landing_lang", value: "ru", url: baseURL! }]);
  await page.goto("/dino", { waitUntil: "networkidle" });
  await expect(page.locator("html")).toHaveAttribute("lang", "ru");
  await expect(page.getByRole("heading", { level: 1, name: "Динозавр учится говорить" })).toBeVisible();
  await page.getByRole("button", { name: "Начать" }).click();
  const title = page.getByRole("heading", { level: 2, name: /^Динозавр сказал \d+ фраз[уы]?!$/ });
  await expect(title).toBeVisible({ timeout: 15_000 });
  await measure(page, "/dino over, RU");
  await expect(page.getByRole("link", { name: "Подобрать курс →" })).toHaveAttribute("href", "/start");
});
