/**
 * docs/decisions/0363: the EN/RU switch in the top bar of /start, /dino, /practice/a2|b1, What's
 * next, /completed, /join, /pass, /invite, and the course and package checkout and return pages,
 * on both phone engines at 360px with touch (and at 1280px for the order of the bar's items).
 *
 * Per route: the header has a group "Language" with EN and RU; RU presses, renames the group
 * «Язык», sets <html lang=ru>, shows a named Russian page string, keeps the URL and survives a
 * reload; EN returns. The group is 44px high; at 1280px it is left of the back link and the pill;
 * every header row at 360px keeps 8px of slack (headerSlack), EN and RU.
 *
 * Then the state a switch must keep: /start's unsent Q1 tick and its URL answers, a /dino run, the
 * buy page's consent tick and currency.
 *
 * Signed out, and as prog002 (the auth.setup storage state). The checkout pages sign in as the
 * seeded buyer through the form and need the lava stub that `npm run e2e` starts (skipped without
 * it, as checkout.spec.ts). Nothing here writes but the language cookie and the buyer's reset.
 */

import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { PHONE_WIDTH } from "../playwright.config";
import { signInThroughForm } from "../scripts/fixtureSignIn";
import { SEED_HINT } from "../scripts/localServer";
import { LOCAL_LAVA } from "../scripts/localPayments";
import { storageStatePath } from "./fixtures";
import { headerSlack } from "./headerSlack";
import { BUYER, resetBuyer } from "./paymentFixtures";

type Lang = "en" | "ru";
/** A page string named per language: the back link's name, or a text the page shows (the eyebrow). */
type Route = { path: string; back?: Record<Lang, string>; text?: Record<Lang, string> };

const Z = "0".repeat(32);
const BACK = {
  start: { en: "Home", ru: "На главную" },
  dino: { en: "Back to courses", ru: "Назад к курсам" },
  practice: { en: "Catalogue", ru: "Каталог" },
  next: { en: "Back to course", ru: "К курсу" },
} as const;

const PUBLIC: Route[] = [
  { path: "/start", back: BACK.start },
  { path: "/dino", back: BACK.dino },
  { path: "/practice/a2", back: BACK.practice },
  { path: "/practice/b1", back: BACK.practice },
  { path: "/courses/no-way/next", back: BACK.next },
  { path: "/completed/future-imperfect", text: { en: "Course complete", ru: "Курс пройден" } },
  { path: `/join/${Z}`, text: { en: "Teacher", ru: "Преподаватель" } },
  { path: `/pass/${Z}`, text: { en: "Free access", ru: "Бесплатный доступ" } },
  { path: `/invite/${Z}`, text: { en: "Invite", ru: "Приглашение" } },
];

const COURSE = `/courses/${LOCAL_LAVA.courseSlug}`;
const PACKAGE = `/packages/${LOCAL_LAVA.bundle.slug}`;
const CHECKOUT: Route[] = [
  { path: `${COURSE}/buy`, text: { en: "Checkout", ru: "Оплата" } },
  { path: `${COURSE}/purchase?order=${LOCAL_LAVA.budgetOrderId}`, text: { en: "Purchase", ru: "Покупка" } },
  { path: `${PACKAGE}/buy`, text: { en: "Package", ru: "Пакет" } },
  { path: `${PACKAGE}/purchase?order=${LOCAL_LAVA.bundle.budgetOrderId}`, text: { en: "Purchase", ru: "Покупка" } },
];

const GROUP_NAME: Record<Lang, string> = { en: "Language", ru: "Язык" };
const PILL_NAME: Record<Lang, string> = { en: "My learning", ru: "Моё обучение" };

const bar = (page: Page) => page.locator("header").first();
const group = (page: Page, lang: Lang) => bar(page).getByRole("group", { name: GROUP_NAME[lang], exact: true });
const pill = (page: Page, lang: Lang) => bar(page).locator(`a[aria-label^="${PILL_NAME[lang]}"], summary[aria-label^="${PILL_NAME[lang]}"]`);

function pageString(page: Page, route: Route, lang: Lang): Locator {
  if (route.back) return bar(page).getByRole("link", { name: route.back[lang], exact: true });
  return page.getByText(route.text![lang], { exact: true }).first();
}

async function setLang(page: Page, baseURL: string | undefined, lang: Lang) {
  await page.context().addCookies([{ name: "colloquiz_landing_lang", value: lang, url: baseURL ?? "" }]);
}

async function measure(page: Page, label: string) {
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  console.log(`[${test.info().project.name}] ${label}: scrollWidth/innerWidth ${m.sw}/${m.iw}`);
  expect(m.sw, `${label} scrolls sideways`).toBeLessThanOrEqual(PHONE_WIDTH);
}

/** Every header row at 360px has 8px or more to spare (0252's rule). */
async function barFits(page: Page, label: string) {
  const rows = await headerSlack(page);
  expect(rows.length, `${label}: nothing measured in the header`).toBeGreaterThan(0);
  for (const r of rows) console.log(`[${test.info().project.name}] ${label} row ${r.row} ${r.items}: need ${r.need} / box ${r.box}, slack ${r.slack}`);
  for (const r of rows) expect(r.slack, `${label} row ${r.row} (${r.items})`).toBeGreaterThanOrEqual(8);
}

/** The switch in `lang`: named for it, the button pressed, the other not, 44px high and visible. */
async function switchIs(page: Page, lang: Lang, label: string) {
  const g = group(page, lang);
  await expect(g, `${label}: the switch is named ${GROUP_NAME[lang]}`).toBeVisible();
  await expect(g.getByRole("button", { name: lang.toUpperCase(), exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(g.getByRole("button", { name: (lang === "en" ? "ru" : "en").toUpperCase(), exact: true })).toHaveAttribute("aria-pressed", "false");
  const box = await g.boundingBox();
  expect(box, `${label}: the switch has a box`).not.toBeNull();
  expect(box!.height, `${label}: the switch is 44px high`).toBeGreaterThanOrEqual(44);
  await expect(page.locator("html")).toHaveAttribute("lang", lang);
}

/** The path and query the browser shows. */
const here = (page: Page) => {
  const u = new URL(page.url());
  return `${u.pathname}${u.search}`;
};

async function oneRoute(page: Page, baseURL: string | undefined, route: Route, who: string) {
  const label = `${who} ${route.path}`;
  await setLang(page, baseURL, "en");
  await page.goto(route.path, { waitUntil: "networkidle" });
  expect(here(page), `${label} stays put`).toBe(route.path);
  await switchIs(page, "en", `${label} en`);
  await expect(pageString(page, route, "en"), `${label}: the English page string`).toBeVisible();
  await barFits(page, `${label} en`);
  await measure(page, `${label} en`);

  await group(page, "en").getByRole("button", { name: "RU", exact: true }).tap();
  await switchIs(page, "ru", `${label} → ru`);
  await expect(pageString(page, route, "ru"), `${label}: the Russian page string follows the switch`).toBeVisible();
  expect(here(page), `${label}: the switch keeps the URL`).toBe(route.path);
  await barFits(page, `${label} ru`);
  await measure(page, `${label} ru`);

  await page.reload({ waitUntil: "networkidle" });
  await switchIs(page, "ru", `${label} ru, reloaded`);
  await expect(pageString(page, route, "ru")).toBeVisible();

  await group(page, "ru").getByRole("button", { name: "EN", exact: true }).tap();
  await switchIs(page, "en", `${label} → en`);
  await expect(pageString(page, route, "en")).toBeVisible();
  expect(here(page)).toBe(route.path);
  await page.reload({ waitUntil: "networkidle" });
  await switchIs(page, "en", `${label} en, reloaded`);
}

/** At 1280px the switch comes before the back link and the pill (the course page's placement). */
async function wideOrder(page: Page, route: Route, signedIn: boolean, who: string) {
  const label = `${who} ${route.path} at 1280px`;
  await page.setViewportSize({ width: 1280, height: 900 });
  try {
    await page.goto(route.path, { waitUntil: "networkidle" });
    const g = await group(page, "en").boundingBox();
    expect(g, `${label}: the switch is visible`).not.toBeNull();
    expect(g!.height, `${label}: 44px high`).toBeGreaterThanOrEqual(44);
    const after: [string, Locator][] = [];
    if (route.back) after.push(["back link", bar(page).getByRole("link", { name: route.back.en, exact: true })]);
    if (signedIn && !route.path.startsWith("/completed/")) after.push(["pill", pill(page, "en")]);
    for (const [name, l] of after) {
      const b = await l.boundingBox();
      expect(b, `${label}: the ${name} is visible`).not.toBeNull();
      expect(g!.x, `${label}: the switch is left of the ${name}`).toBeLessThan(b!.x);
    }
    console.log(`[${test.info().project.name}] ${label}: switch x ${Math.round(g!.x)} h ${g!.height}; ${after.map(([n]) => n).join(", ") || "nothing"} after it`);
  } finally {
    await page.setViewportSize({ width: PHONE_WIDTH, height: page.viewportSize()?.height ?? 800 });
  }
}

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  for (const route of PUBLIC) {
    test(`the switch on ${route.path}`, async ({ page, baseURL }) => {
      await oneRoute(page, baseURL, route, "signed out");
      await wideOrder(page, route, false, "signed out");
    });
  }

  test("/start: an unsent Q1 tick and the URL's answers survive the switch", async ({ page, baseURL }) => {
    await setLang(page, baseURL, "en");
    await page.goto("/start", { waitUntil: "networkidle" });
    const box = page.getByRole("checkbox").nth(1);
    await box.check();
    await group(page, "en").getByRole("button", { name: "RU", exact: true }).tap();
    await switchIs(page, "ru", "/start Q1 → ru");
    await expect(page.getByText("Вопрос 1", { exact: true })).toBeVisible();
    await expect(box, "the tick is still there").toBeChecked();
    await expect(page.getByRole("checkbox", { checked: true }), "only that tick").toHaveCount(1);
    expect(here(page)).toBe("/start");

    await page.goto("/start?g=talk", { waitUntil: "networkidle" });
    await expect(page.getByText("Что из этого про вас?")).toBeVisible();
    await group(page, "ru").getByRole("button", { name: "EN", exact: true }).tap();
    await switchIs(page, "en", "/start Q2 → en");
    await expect(page.getByText("Which sounds most like you?")).toBeVisible();
    await expect(page.getByText("Question 2", { exact: true })).toBeVisible();
    expect(here(page), "Q2's URL is unchanged").toBe("/start?g=talk");
  });

  test("/dino: a run goes on through the switch", async ({ page, baseURL }) => {
    await setLang(page, baseURL, "en");
    await page.goto("/dino", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Start", exact: true }).tap();
    // Named in either language: the switch renames it.
    const field = page.getByRole("button", { name: /^(Game field|Игровое поле)/ });
    await expect(field).toBeFocused();
    const tiles = async () => (await page.locator("dl dd").allInnerTexts()).slice(0, 2).map(Number);
    // What the run has drawn on the field: obstacles and phrases, each placed by a translateX. The
    // ready screen draws none, so a run that reset would show 0 (the check is never against an
    // empty field: the tap waits for the first one).
    const drawn = () => field.locator('span[style*="translateX"]').count();
    await expect.poll(drawn, { message: "the run draws its first obstacle", timeout: 15_000 }).toBeGreaterThan(0);
    const before = await tiles();
    await group(page, "en").getByRole("button", { name: "RU", exact: true }).tap();
    await switchIs(page, "ru", "/dino run → ru");
    await expect(page.locator("dl")).toContainText("фраз");
    // The Start screen never comes back: neither its button nor its title, in either language;
    // the run goes on, or ends in its own end card, with its counts.
    for (let i = 0; i < 5; i++) {
      await expect(page.getByRole("button", { name: /^(Start|Начать)$/ })).toHaveCount(0);
      await expect(page.getByText(/^(Help the dino talk\?|Поможешь ему заговорить\?)$/)).toHaveCount(0);
      expect(await drawn(), "the run's obstacles are still drawn").toBeGreaterThan(0);
      const now = await tiles();
      expect(now[0], "phrases").toBeGreaterThanOrEqual(before[0]);
      expect(now[1], "jumped").toBeGreaterThanOrEqual(before[1]);
      await page.waitForTimeout(300);
    }
    console.log(`[${test.info().project.name}] /dino tiles before the tap ${before.join("/")}, after ${(await tiles()).join("/")}; ${await drawn()} drawn on the field`);
  });
});

test.describe("signed in as prog002", () => {
  test.use({ storageState: storageStatePath("prog002") });

  // What's next sends a signed-in learner who has not finished the course to the course page
  // (lib/whatsNext/server.ts), and no local fixture has finished no-way: signed out only.
  for (const route of PUBLIC.filter((r) => !r.path.endsWith("/next"))) {
    test(`the switch on ${route.path}`, async ({ page, baseURL }) => {
      await oneRoute(page, baseURL, route, "prog002");
      await wideOrder(page, route, true, "prog002");
    });
  }
});

test.describe("checkout, signed in as the buyer", () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test.skip(!process.env.E2E_LAVA_STUB, "needs the lava stub that `npm run e2e` starts without --url");

  // Signed in once per engine and the session's cookies handed to each test: five trips through
  // the login form per engine timed out once on WebKit in the first run (the form's own 15s wait).
  let session: Awaited<ReturnType<BrowserContext["cookies"]>> = [];
  test.beforeAll(async ({ browser, baseURL }) => {
    // Owns nothing and has no open order, so both buy pages show their form.
    await resetBuyer();
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    try {
      await signInThroughForm(await context.newPage(), baseURL ?? "", BUYER, `is missing on ${baseURL}: ${SEED_HINT}`);
      session = await context.cookies();
    } finally {
      await context.close();
    }
  });

  test.beforeEach(async ({ page }) => {
    await page.context().addCookies(session);
  });

  for (const route of CHECKOUT) {
    test(`the switch on ${route.path}`, async ({ page, baseURL }) => {
      await oneRoute(page, baseURL, route, "buyer");
      await wideOrder(page, route, true, "buyer");
    });
  }

  test("the buy page keeps the consent tick and the currency through the switch", async ({ page, baseURL }) => {
    await setLang(page, baseURL, "en");
    await page.goto(`${COURSE}/buy`, { waitUntil: "networkidle" });
    await expect(page.locator("[data-checkout-state]")).toHaveAttribute("data-checkout-state", "form");
    await page.getByRole("checkbox").check();
    await expect(page.getByRole("radio")).toHaveCount(2);
    await page.getByRole("radio").nth(1).check();
    await group(page, "en").getByRole("button", { name: "RU", exact: true }).tap();
    await switchIs(page, "ru", "buy form → ru");
    await expect(page.getByText("Оплата", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("checkbox"), "the consent tick").toBeChecked();
    await expect(page.getByRole("radio").nth(1), "the second currency").toBeChecked();
    await expect(page.getByRole("radio").first()).not.toBeChecked();
    expect(here(page)).toBe(`${COURSE}/buy`);
  });
});
