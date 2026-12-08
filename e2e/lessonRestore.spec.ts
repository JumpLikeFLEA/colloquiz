/**
 * PLAY-025 (docs/decisions/0298): a learner who answers every exercise, leaves and comes back sees
 * each answer restored and checked, for every item type (the seeded restore-lesson has one of
 * each: selection, selection_grid, ordering, matching pairs and sort, slots typed and drag).
 * "Retake lesson" empties the page, and a reload after it stays empty in this browser.
 *
 * Signed out the answers come from the browser's attempt store; signed in (prog002-learner) from
 * lesson_attempts on the local stack. A signed-in run leaves its attempts on the local stack, so
 * the next run opens on restored answers and retakes first.
 */

import { expect, test, type Page } from "@playwright/test";
import { storageStatePath } from "./fixtures";

const LESSON = "/courses/play-006-smoke/restore-lesson";
const EXERCISES = ["r-selection", "r-grid", "r-ordering", "r-matching", "r-sort", "r-typed", "r-drag"];

const card = (page: Page, id: string) => page.locator(`#exercise-${id}`);
const checkButtons = (page: Page) => page.getByRole("button", { name: "Check", exact: true });

async function width(page: Page, label: string) {
  const w = await page.evaluate(() => `${document.documentElement.scrollWidth}/${window.innerWidth}`);
  console.log(`[${test.info().project.name}] ${label}: scrollWidth/innerWidth ${w}`);
  expect(w, `${label}: no horizontal scroll`).toBe("360/360");
}

async function open(page: Page) {
  await page.goto(LESSON, { waitUntil: "networkidle" });
  await expect(page.getByRole("progressbar")).toBeVisible();
  // The renderers are lazy chunks, and restored answers from the local store arrive after hydration.
  await expect(card(page, "r-drag").getByText(/Fill in the gaps/)).toBeVisible();
  await page.waitForTimeout(300);
}

async function answerEverything(page: Page) {
  await card(page, "r-selection").getByRole("radio", { name: /She goes to school/ }).click();
  for (const group of await card(page, "r-grid").getByRole("group").all()) await group.getByRole("button", { name: "True" }).click();
  await card(page, "r-sort").getByRole("button", { name: "cat", exact: true }).click();
  await card(page, "r-sort").getByRole("button", { name: "Animals" }).click();
  await card(page, "r-typed").getByRole("textbox").first().fill("go");
  // Tapping a bank word with no gap selected fills the first empty gap.
  await card(page, "r-drag").getByRole("button", { name: /^go$/ }).first().click();
  for (const id of EXERCISES) {
    await card(page, id).getByRole("button", { name: "Check", exact: true }).click();
    await expect(card(page, id).getByRole("button", { name: "Check", exact: true })).toHaveCount(0);
  }
}

async function leaveAndReturn(page: Page) {
  await open(page);
  if ((await checkButtons(page).count()) < EXERCISES.length) {
    // A signed-in run that follows another opens on that run's answers.
    await page.getByRole("button", { name: "Retake lesson" }).first().click();
  }
  await expect(checkButtons(page)).toHaveCount(EXERCISES.length);
  await answerEverything(page);
  const typedBefore = await card(page, "r-typed").getByRole("textbox").first().inputValue();

  await page.goto("/courses/play-006-smoke", { waitUntil: "networkidle" });
  await open(page);

  // Every exercise is back, checked: no Check button, no "Answered before", the typed text as typed.
  await expect(checkButtons(page)).toHaveCount(0);
  await expect(page.getByText("Answered before")).toHaveCount(0);
  expect(await card(page, "r-typed").getByRole("textbox").first().inputValue()).toBe(typedBefore);
  await expect(card(page, "r-selection").getByRole("radio", { name: /She goes to school/ })).toBeDisabled();
  await expect(card(page, "r-selection").getByRole("radio", { name: /She goes to school/ })).toHaveAttribute("aria-checked", "true");
  await expect(card(page, "r-drag").getByRole("button", { name: /^"go" in gap 1/ })).toHaveCount(1);
  await expect(page.getByText(`${EXERCISES.length}/${EXERCISES.length}`)).toBeVisible();
  await width(page, "returned");

  await page.getByRole("button", { name: "Retake lesson" }).first().click();
  await expect(checkButtons(page)).toHaveCount(EXERCISES.length);
  await expect(page.getByText(`0/${EXERCISES.length}`)).toBeVisible();
  await expect(page.getByText(/^Your best: \d+%$/)).toBeVisible();
  await width(page, "after Retake");

  await page.reload({ waitUntil: "networkidle" });
  await open(page);
  await expect(checkButtons(page)).toHaveCount(EXERCISES.length);
  await width(page, "reloaded after Retake");
}

test("signed out: answers come back checked, and Retake empties the page", async ({ page }) => {
  await leaveAndReturn(page);
});

test.describe("signed in as prog002-learner", () => {
  test.use({ storageState: storageStatePath("prog002") });
  test("answers come back checked from the server, and Retake empties the page", async ({ page }) => {
    await leaveAndReturn(page);
  });
});
