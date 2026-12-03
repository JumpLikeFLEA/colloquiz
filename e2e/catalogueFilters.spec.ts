/**
 * SHELL-041 (docs/decisions/0275): the catalogue's filters, on `/courses` since 0277 (they were on the
 * landing), anonymous, on both phone engines
 * at 360px with touch. Needs the seed's tags (scripts/seed-local-fixtures.ts `seedCatalogueTopics`).
 * The seeded listed courses and what the counts below are derived from:
 *
 *   course                  level  price  topics
 *   play-006-smoke          A2     paid   travel
 *   cal-demo                A2     paid   -
 *   no-way                  A2     free   conversational, idioms
 *   tricky-pairs            A2     none   grammar, phrasal-verbs
 *   future-imperfect        B1     free   grammar
 *   coh005-fixture          B1     paid   conversational
 *   songs-enjoy-the-silence B1     none   songs
 *
 * 7 courses; A2 4, B1 3; B1 alone leaves `travel` at 0.
 */

import { expect, test, type Locator, type Page } from "@playwright/test";
import { PHONE_WIDTH } from "../playwright.config";

test.use({ storageState: { cookies: [], origins: [] } });

async function measure(page: Page, label: string) {
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  console.log(`[${test.info().project.name}] ${label}: scrollWidth/innerWidth ${m.sw}/${m.iw}`);
  expect(m.sw, `${label} scrolls sideways`).toBeLessThanOrEqual(PHONE_WIDTH);
}

const group = (page: Page, name: string): Locator => page.getByRole("group", { name, exact: true });
const chip = (page: Page, g: string, label: string): Locator =>
  group(page, g).getByRole("button", { name: new RegExp(`^${label}( \\d+)?$`) });
const cards = (page: Page): Locator => page.locator('main a[href^="/courses/"]');
const shownCount = (page: Page, text: RegExp): Locator => page.locator("main p[aria-live]").filter({ hasText: text });

test("two levels, then a topic: the result and the counts match the fixture; a 0 chip does nothing; Reset clears", async ({ page }) => {
  await page.goto("/courses", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1, name: "Courses" })).toBeVisible();
  await expect(cards(page)).toHaveCount(7);
  await expect(shownCount(page, /^7 courses$/)).toBeVisible();
  await measure(page, "no filter");

  // Unselected chips show their count alone in the group.
  await expect(chip(page, "Level", "A2")).toHaveText("A2 4");
  await expect(chip(page, "Level", "B1")).toHaveText("B1 3");
  await expect(chip(page, "Price", "Free")).toHaveText("Free 2");
  await expect(chip(page, "Price", "Paid")).toHaveText("Paid 3");
  // A topic nobody carries has no chip.
  await expect(group(page, "Topic").getByRole("button", { name: /Movies/ })).toHaveCount(0);

  // B1 alone leaves Travel (an A2 course) at 0: dimmed, and a tap does nothing.
  await chip(page, "Level", "B1").click();
  await expect(shownCount(page, /^3 courses$/)).toBeVisible();
  await expect(page).toHaveURL(/\/courses\?level=B1$/);
  const travel = chip(page, "Topic", "Travel");
  await expect(travel).toHaveText("Travel 0");
  await expect(travel).toHaveAttribute("aria-disabled", "true");
  const urlBefore = page.url();
  await travel.click({ force: true }); // aria-disabled: Playwright would otherwise wait for it to enable
  await expect(travel).toHaveAttribute("aria-pressed", "false");
  expect(page.url()).toBe(urlBefore);
  await expect(cards(page)).toHaveCount(3);

  // Both levels: everything again. Then a topic narrows to the two Grammar courses.
  await chip(page, "Level", "A2").click();
  await expect(page).toHaveURL(/\/courses\?level=A2,B1$/);
  await expect(cards(page)).toHaveCount(7);
  await expect(chip(page, "Level", "A2")).toHaveAttribute("aria-pressed", "true");
  await chip(page, "Topic", "Grammar").click();
  await expect(page).toHaveURL(/\/courses\?level=A2,B1&topic=grammar$/);
  await expect(shownCount(page, /^2 courses$/)).toBeVisible();
  await expect(cards(page)).toHaveCount(2);
  await expect(page.getByRole("link", { name: /Tricky Pairs/ })).toBeVisible();
  // The selected topic leads the card's topic line; the other keeps its position order.
  await expect(page.getByRole("link", { name: /Tricky Pairs/ }).locator("li").first()).toHaveText("Grammar");
  await measure(page, "two levels and a topic");

  // OR within a group: a second topic widens the result.
  await chip(page, "Topic", "Songs").click();
  await expect(cards(page)).toHaveCount(3);
  await measure(page, "two levels and two topics");

  await page.getByRole("button", { name: "Reset filters" }).click();
  await expect(cards(page)).toHaveCount(7);
  await expect(page.getByRole("button", { name: "Reset filters" })).toHaveCount(0);
  await expect(page).toHaveURL(/\/courses$/);
});

test("an empty result (a link) says so and Reset brings the courses back", async ({ page }) => {
  // B1 and Travel: no course is both.
  await page.goto("/courses?level=B1&topic=travel", { waitUntil: "networkidle" });
  await expect(page.getByText("No courses match these filters.")).toBeVisible();
  await expect(cards(page)).toHaveCount(0);
  await expect(shownCount(page, /^0 courses$/)).toBeVisible();
  await measure(page, "empty result");
  await page.getByRole("button", { name: "Reset filters" }).click();
  await expect(cards(page)).toHaveCount(7);
});

test("a deep link is filtered in the first server response; unknown values are ignored", async ({ page, request }) => {
  // The page's data payload carries every course, so count the rendered card links instead.
  const cardLinks = (html: string) => [...html.matchAll(/<a [^>]*href="\/courses\/([a-z0-9-]+)"/g)].map((m) => m[1]);
  const filtered = cardLinks(await (await request.get("/courses?topic=songs")).text());
  expect(filtered).toEqual(["songs-enjoy-the-silence"]);

  // Unknown level, unknown and wrong-case topic, unknown price: all ignored, so every card shows.
  const ignored = cardLinks(await (await request.get("/courses?level=Z9&topic=nope,SONGS&price=cheap")).text());
  expect(ignored).toHaveLength(7);

  await page.goto("/courses?topic=songs", { waitUntil: "networkidle" });
  await expect(cards(page)).toHaveCount(1);
  await expect(chip(page, "Topic", "Songs")).toHaveAttribute("aria-pressed", "true");
});

test("Back after opening a course returns to the same selection", async ({ page }) => {
  await page.goto("/courses", { waitUntil: "networkidle" });
  await chip(page, "Level", "B1").click();
  await chip(page, "Topic", "Grammar").click();
  await expect(cards(page)).toHaveCount(1);
  await page.getByRole("link", { name: /Future Imperfect/ }).first().click();
  await expect(page).toHaveURL(/\/courses\/future-imperfect$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/courses\?level=B1&topic=grammar$/);
  await expect(cards(page)).toHaveCount(1);
  await expect(chip(page, "Topic", "Grammar")).toHaveAttribute("aria-pressed", "true");
});

test("with the RU cookie the labels are Russian", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "colloquiz_landing_lang", value: "ru", url: baseURL! }]);
  await page.goto("/courses?topic=grammar", { waitUntil: "networkidle" });
  await expect(group(page, "Тема")).toBeVisible();
  await expect(group(page, "Уровень")).toBeVisible();
  await expect(group(page, "Цена").getByRole("button", { name: /^Бесплатно/ })).toBeVisible();
  await expect(group(page, "Тема").getByRole("button", { name: /^Грамматика/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Сбросить фильтры" })).toBeVisible();
  await expect(page.locator("main p[aria-live]")).toHaveText("2 курса");
  await measure(page, "RU, a topic picked");
});

test("an old filter link to the landing goes to /courses with its picks (0277)", async ({ page }) => {
  await page.goto("/?level=B1&topic=grammar#catalogue", { waitUntil: "networkidle" });
  // The browser carries the fragment across the redirect; it names nothing on /courses.
  await expect(page).toHaveURL(/\/courses\?level=B1&topic=grammar(#catalogue)?$/);
  await expect(cards(page)).toHaveCount(1);
  await expect(chip(page, "Topic", "Grammar")).toHaveAttribute("aria-pressed", "true");
  await measure(page, "redirected filter link");
});

test("the landing's courses block links to /courses with the live count (0277)", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  // A bare /#catalogue keeps landing on the block, which carries the id.
  await expect(page.locator("#catalogue")).toHaveCount(1);
  const all = page.locator("#catalogue").getByRole("link", { name: /^All 7 courses/ });
  await expect(all).toHaveAttribute("href", "/courses");
  // No catalogue grid on the landing. The only course links are the talking dino's card, which sits in
  // the `data-paper-quiet` stage (the seed gives one course signature phrases, so the stage is drawn).
  await expect(page.locator('main a[href^="/courses/"]:not([data-paper-quiet] *)')).toHaveCount(0);
  await measure(page, "landing, courses block");
  await all.click();
  await expect(page).toHaveURL(/\/courses$/);
  await expect(cards(page)).toHaveCount(7);
});
