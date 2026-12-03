/**
 * ONB-002 (docs/decisions/0257): the onboarding quiz behind the landing's "Start for free", anonymous,
 * on both phone engines at 360px with touch. Needs the seed's `no-way` (listed, one lesson open to
 * anyone: `first-steps`), `tricky-pairs` and `songs-enjoy-the-silence` (listed, no lessons); see
 * scripts/seed-local-fixtures.ts `seedOnboardingFixture`.
 */

import { expect, test, type Page } from "@playwright/test";
import { PHONE_WIDTH } from "../playwright.config";

test.use({ storageState: { cookies: [], origins: [] } });

async function measure(page: Page, label: string) {
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  console.log(`[${test.info().project.name}] ${label}: scrollWidth/innerWidth ${m.sw}/${m.iw}`);
  expect(m.sw, `${label} scrolls sideways`).toBeLessThanOrEqual(PHONE_WIDTH);
}

const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });

const progressMax = (page: Page) => page.getByRole("progressbar").getAttribute("aria-valuemax");

test("landing → Q1 → Q2 → Q3 → result → the first lesson plays; Back returns to the result", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Start for free" }).first().click();
  await expect(page).toHaveURL(/\/start$/);
  await expect(page.locator("main").getByText("What do you need English for most right now?")).toBeVisible();
  await measure(page, "Q1");

  await page.getByLabel("To talk with people more freely").check();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(heading(page, "Which sounds most like you?")).toBeVisible();
  await measure(page, "Q2");

  await page.getByRole("link", { name: /I understand simple phrases/ }).click();
  await expect(heading(page, "What happens most often when you talk to someone?")).toBeVisible();
  await measure(page, "Q3");

  await page.getByRole("link", { name: /I get lost and don't know how to react/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Your result" })).toBeVisible();
  await measure(page, "result");
  const resultUrl = page.url();

  await page.getByRole("link", { name: "Start for free" }).click();
  await expect(page).toHaveURL(/\/courses\/no-way\/first-steps$/);
  await expect(page.getByText(/Exercise 1 of/).first()).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(resultUrl);
  await expect(page.getByRole("heading", { level: 1, name: "Your result" })).toBeVisible();
});

test("three goals: the error shows and the picks are kept", async ({ page }) => {
  await page.goto("/start", { waitUntil: "networkidle" });
  for (const goal of ["To talk with people more freely", "To travel without stress", "For work"]) {
    await page.getByLabel(goal).check();
  }
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("You can pick up to two")).toBeVisible();
  await expect(page.locator('input[name="g"]:checked')).toHaveCount(3);
  await measure(page, "Q1 with the error");

  await page.getByLabel("For work").uncheck();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(heading(page, "Which sounds most like you?")).toBeVisible();
});

test("no goal ticked: the error shows", async ({ page }) => {
  await page.goto("/start", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("Pick at least one")).toBeVisible();
});

test("talk + work at A2 asks three questions", async ({ page }) => {
  await page.goto("/start", { waitUntil: "networkidle" });
  await page.getByLabel("To talk with people more freely").check();
  await page.getByLabel("For work").check();
  await page.getByRole("button", { name: "Next" }).click();
  expect(await progressMax(page)).toBe("3");
  await page.getByRole("link", { name: /I understand simple phrases/ }).click();
  expect(await progressMax(page)).toBe("3");
  await page.getByRole("link", { name: /I get lost and don't know how to react/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Your result" })).toBeVisible();
  await expect(page.getByText('Next step: "English for work"')).toBeVisible();
  await measure(page, "talk + work result");
});

test("a route with nothing playable shows the note and still starts a lesson; the songs card links its live course", async ({ page }) => {
  await page.goto("/start?g=talk&l=3&talk=2", { waitUntil: "networkidle" });
  await expect(page.getByText(/This route is still being filled/)).toBeVisible();
  await measure(page, "nothing playable");
  await page.getByRole("link", { name: "Start for free" }).click();
  await expect(page).toHaveURL(/\/courses\/no-way\/first-steps$/);

  await page.goto("/start?g=fun&l=3", { waitUntil: "networkidle" });
  await expect(page.getByRole("link", { name: /Enjoy the Silence/ })).toHaveAttribute("href", "/courses/songs-enjoy-the-silence");
  await measure(page, "songs card");
});

test("two routes at 360", async ({ page }) => {
  await page.goto("/start?g=talk&g=grammar&l=1&talk=1&grammar=1", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 2 })).toHaveCount(2);
  await measure(page, "two routes");
});

test("the saved Russian choice gives Russian copy", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "colloquiz_landing_lang", value: "ru", url: baseURL! }]);
  await page.goto("/start", { waitUntil: "networkidle" });
  await expect(heading(page, "Найдём, с чего начать именно вам")).toBeVisible();
  await expect(page.locator("main").getByText("Для чего вам сейчас больше всего нужен английский?")).toBeVisible();
  await measure(page, "Q1 (ru)");
});
