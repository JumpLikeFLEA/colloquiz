/**
 * docs/decisions/0308: the landing is for visitors. A signed-in learner who opens `/` goes to /my and
 * an editor to /studio, right after sign-in and on a later visit; `/?view=landing` still shows the
 * landing. A learner with no course yet stays on the landing instead (0353). Both phone engines at 360px with touch, local stack fixtures (play006-*).
 *
 * Signs in through the real form from `/login?next=/`, the landing's own "Log in" link, in this spec's
 * own context. play006-entitled and play006-editor, not play006-signedin: accountPill.spec.ts signs that
 * one out, which ends every session of the user.
 */

import { expect, test, type Page } from "@playwright/test";
import { LANDING_VIEW_HREF } from "../lib/landingView";
import { PHONE_WIDTH } from "../playwright.config";
import { FIXTURE_PASSWORD } from "../scripts/fixtureSignIn";

const LEARNER = "play006-entitled@example.com";
const EDITOR = "play006-editor@example.com";
/** docs/decisions/0353: no course, so their `/` is the landing (scripts/seed-local-fixtures.ts). */
const NEW_LEARNER = "onb-new-learner@example.com";

test.use({ storageState: { cookies: [], origins: [] } });

/** The landing: its courses block (an id only it has) and the hero button. */
async function expectLanding(page: Page) {
  await expect(page.locator("#catalogue")).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Start for free" }).first()).toBeVisible();
}

async function logInFromLanding(page: Page, email: string, landsOn: string) {
  await page.goto("/", { waitUntil: "networkidle" });
  await expectLanding(page);
  await page.getByRole("link", { name: "Log in" }).tap();
  await page.waitForURL((u) => u.pathname === "/login");
  await page.waitForLoadState("networkidle");
  await page.fill("#email", email);
  await page.fill("#password", FIXTURE_PASSWORD);
  await page.click("button[type=submit]");
  await page.waitForURL((u) => u.pathname === landsOn);
}

/** The redirects `path` answers with for this context's cookies, without following them in a page. */
async function hops(page: Page, path: string): Promise<string[]> {
  const out: string[] = [];
  let next: string | undefined = path;
  while (next && out.length < 5) {
    const res = await page.request.get(next, { maxRedirects: 0 });
    const to: string | undefined = res.headers()["location"];
    if (!to) break;
    const url: URL = new URL(to, res.url());
    out.push(`${res.status()} ${url.pathname}${url.search}`);
    next = url.toString();
  }
  console.log(`[${test.info().project.name}] ${path}: ${out.join(" -> ") || "no redirect"}`);
  return out;
}

test("signed out: / is the landing, with no redirect", async ({ page }) => {
  expect(await hops(page, "/")).toEqual([]);
  await page.goto("/");
  await expectLanding(page);
});

test("learner: sign-in and every later visit land on /my; the landing is still there by name", async ({ page }) => {
  await logInFromLanding(page, LEARNER, "/my");
  // 0362: /my opens with the greeting; the pill names the place.
  await expect(page.getByRole("heading", { level: 1, name: /^Welcome back/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "My learning", exact: true })).toHaveAttribute("aria-current", "page");

  expect(await hops(page, "/")).toEqual(["307 /my"]);
  expect(await hops(page, "/?fbclid=abc&utm_source=instagram")).toEqual(["307 /my"]);
  expect(await hops(page, "/login")).toEqual(["307 /", "307 /my"]);
  expect(await hops(page, "/?level=B1")).toEqual(["307 /courses?level=B1"]);
  expect(await hops(page, LANDING_VIEW_HREF)).toEqual([]);

  // The wordmark links to `/` for a learner (0353); with a course, `/` goes on to /my.
  await page.goto("/courses/future-imperfect");
  await expect(page.getByRole("link", { name: "Floyd", exact: true })).toHaveAttribute("href", "/");
  await page.getByRole("link", { name: "Floyd", exact: true }).tap();
  await page.waitForURL((u) => u.pathname === "/my");

  await page.goto(LANDING_VIEW_HREF);
  await expectLanding(page);
});

test("editor: sign-in and later visits land on /studio; View site shows the landing; the wordmark goes to /my, whose main block offers the quiz", async ({ page, baseURL }) => {
  await logInFromLanding(page, EDITOR, "/studio");
  expect(await hops(page, "/")).toEqual(["307 /studio"]);

  await page.goto("/studio", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Toggle sidebar" }).first().tap();
  await page.getByRole("link", { name: "View site" }).tap();
  await page.waitForURL((u) => u.pathname === "/" && u.search === "?view=landing");
  await expectLanding(page);

  // An editor's wordmark still links to /my (0308 Decision 5), even with no course.
  await page.goto("/courses/future-imperfect");
  await expect(page.getByRole("link", { name: "Floyd", exact: true })).toHaveAttribute("href", "/my");
  await page.getByRole("link", { name: "Floyd", exact: true }).tap();
  await page.waitForURL((u) => u.pathname === "/my");

  // This account has no course, so /my shows the New main block (the state a new learner lands on, 0362).
  for (const [lang, quiz, browse] of [
    ["en", "Start for free", "Browse courses"],
    ["ru", "Начать бесплатно", "Все курсы"],
  ]) {
    await page.context().addCookies([{ name: "colloquiz_landing_lang", value: lang, url: baseURL ?? "" }]);
    await page.goto("/my", { waitUntil: "networkidle" });
    const courses = page.locator('[data-my="main"][data-main="new"]');
    await expect(courses.getByRole("link", { name: quiz })).toHaveAttribute("href", "/start");
    await expect(courses.getByRole("link", { name: browse })).toHaveAttribute("href", "/courses");
    const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    console.log(`[${test.info().project.name}] /my with no courses, ${lang}: scrollWidth/innerWidth ${m.sw}/${m.iw}`);
    expect(m.sw).toBeLessThanOrEqual(PHONE_WIDTH);
    await courses.screenshot({ path: test.info().outputPath(`my-empty-${lang}.png`) });
  }
});

test("new learner with no course: sign-in and later visits stay on the landing, which leads to the quiz (0353)", async ({ page, baseURL }) => {
  await logInFromLanding(page, NEW_LEARNER, "/");
  await expectLanding(page);
  await expect(page.getByRole("link", { name: "My learning" }).first()).toBeVisible();

  expect(await hops(page, "/")).toEqual([]);
  expect(await hops(page, "/?fbclid=abc&utm_source=instagram")).toEqual([]);
  expect(await hops(page, "/login")).toEqual(["307 /"]);
  expect(await hops(page, "/?level=B1")).toEqual(["307 /courses?level=B1"]);
  expect(await hops(page, LANDING_VIEW_HREF)).toEqual([]);

  for (const [lang, quiz, pill] of [
    ["en", "Start for free", "My learning"],
    ["ru", "Начать бесплатно", "Моё обучение"],
  ]) {
    await page.context().addCookies([{ name: "colloquiz_landing_lang", value: lang, url: baseURL ?? "" }]);
    await page.goto("/", { waitUntil: "networkidle" });
    expect(new URL(page.url()).pathname).toBe("/");
    await expect(page.getByRole("link", { name: pill }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: quiz }).first()).toBeVisible();
    const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    console.log(`[${test.info().project.name}] / signed in with no course, ${lang}: scrollWidth/innerWidth ${m.sw}/${m.iw}`);
    expect(m.sw).toBeLessThanOrEqual(PHONE_WIDTH);
    await page.screenshot({ path: test.info().outputPath(`landing-new-learner-${lang}.png`) });
  }

  await page.getByRole("link", { name: "Начать бесплатно" }).first().tap();
  await page.waitForURL((u) => u.pathname === "/start");

  // The wordmark on a course page links to `/`, which keeps this learner on the landing (0353).
  await page.goto("/courses/future-imperfect", { waitUntil: "networkidle" });
  const wordmark = page.getByRole("link", { name: "Floyd", exact: true });
  await expect(wordmark).toHaveAttribute("href", "/");
  await wordmark.tap();
  await page.waitForURL((u) => u.pathname === "/" && u.search === "");
  await expect(page.getByRole("link", { name: "Моё обучение" }).first()).toBeVisible();
});
