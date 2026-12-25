/**
 * docs/decisions/0364: the EN/RU switch in the lesson's own top bar, on the lesson page (free, paid,
 * sign-in), /runs, and the author's preview and Visitor view, on both phone engines at 360px with
 * touch (and at 1280px for the order of the bar's items).
 *
 * Per route: the header has a group "Language" with EN and RU; RU presses, renames the group
 * «Язык», sets <html lang=ru>, shows a named Russian string, keeps the URL and survives a reload;
 * EN returns. The group is 44px high; at 1280px it is left of the back link and the pill; every
 * header row at 360px keeps 8px of slack (headerSlack), EN and RU.
 *
 * Then what a switch must keep (Behaviour 6): a gap typed but not checked, one typed while the
 * Server Action is held back 3s, a checked exercise's result and feedback, the strip's numbers, no
 * second lesson_start and no new row in the local attempt store; a writing draft; a voice take.
 *
 * Signed out, as prog002 and prog007 (auth.setup's storage states), and as play006-editor, signed
 * in once per engine (the 0363 D7 precedent). Nothing here writes but the language cookie, the
 * signed-out learner's own localStorage and the funnel events the lessons send.
 */

import { createClient } from "@supabase/supabase-js";
import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { PHONE_WIDTH } from "../playwright.config";
import { FIXTURE_PASSWORD, signInThroughForm } from "../scripts/fixtureSignIn";
import { storageStatePath } from "./fixtures";
import { headerSlack } from "./headerSlack";

type Lang = "en" | "ru";
/** A page string named per language, and whether it is the bar's back link. */
type Route = { path: string; text: Record<Lang, string>; backLink?: boolean; pill?: boolean };

const SMOKE = "/courses/play-006-smoke";
const BACK = { en: "Back to course", ru: "К курсу" };
const FREE: Route = { path: `${SMOKE}/free-lesson`, text: BACK, backLink: true };
const PAID: Route = { path: `${SMOKE}/paid-lesson`, text: { en: "This lesson opens when you buy the course.", ru: "Этот урок откроется после покупки курса." } };
const SIGNIN: Route = { path: `${SMOKE}/signin-lesson`, text: { en: "Sign in to open this lesson", ru: "Войдите, чтобы открыть этот урок" } };
const RUN_COHORT = "/runs/c0050000-0000-4000-8000-00000000f1a0";
const RUN_FINAL = "/runs/c0050000-0000-4000-8000-00000000f1a1";
const BEFORE_AFTER = { en: "Before and after", ru: "До и после" };
const GAPS = `${SMOKE}/gaps-lesson`;
const WRITING = `${SMOKE}/writing-lesson`;
const VOICE = "/courses/prog014-fixture/open-list";
const EDITOR = "play006-editor@example.com";

const GROUP_NAME: Record<Lang, string> = { en: "Language", ru: "Язык" };
const PILL_NAME: Record<Lang, string> = { en: "My learning", ru: "Моё обучение" };
const ATTEMPTS_KEY = "alliengll.attempts.v1";

const bar = (page: Page) => page.locator("header").first();
const group = (page: Page, lang: Lang) => bar(page).getByRole("group", { name: GROUP_NAME[lang], exact: true });
const pill = (page: Page, lang: Lang) => bar(page).locator(`a[aria-label^="${PILL_NAME[lang]}"], summary[aria-label^="${PILL_NAME[lang]}"]`);
const tapLang = (page: Page, from: Lang, to: Lang) => group(page, from).getByRole("button", { name: to.toUpperCase(), exact: true }).tap();

function pageString(page: Page, route: Route, lang: Lang): Locator {
  if (route.backLink) return bar(page).getByRole("link", { name: route.text[lang], exact: true });
  return page.getByText(route.text[lang], { exact: true }).first();
}

function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || !/localhost|127\.0\.0\.1/.test(url)) {
    throw new Error(`this spec needs the local stack's URL and service key in the env (got ${url ?? "no URL"})`);
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

/** A play-006-smoke lesson's id and its published version, read with the service key. */
async function smokeLesson(slug: string): Promise<{ id: string; published: string }> {
  const { data: course, error: courseErr } = await admin().from("courses").select("id").eq("slug", "play-006-smoke").single();
  if (courseErr) throw courseErr;
  const { data, error } = await admin().from("lessons").select("id, published_version_id").eq("course_id", course.id).eq("slug", slug).single();
  if (error) throw error;
  if (!data.published_version_id) throw new Error(`${slug} has no published version: seed the local stack`);
  return { id: data.id as string, published: data.published_version_id as string };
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

// Each route is loaded six times at 360px and once at 1280px, in two languages.
test.describe.configure({ timeout: 120_000 });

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

  await tapLang(page, "en", "ru");
  await switchIs(page, "ru", `${label} → ru`);
  await expect(pageString(page, route, "ru"), `${label}: the Russian page string follows the switch`).toBeVisible();
  expect(here(page), `${label}: the switch keeps the URL`).toBe(route.path);
  await barFits(page, `${label} ru`);
  await measure(page, `${label} ru`);

  await page.reload({ waitUntil: "networkidle" });
  await switchIs(page, "ru", `${label} ru, reloaded`);
  await expect(pageString(page, route, "ru")).toBeVisible();

  await tapLang(page, "ru", "en");
  await switchIs(page, "en", `${label} → en`);
  await expect(pageString(page, route, "en")).toBeVisible();
  expect(here(page)).toBe(route.path);
  await page.reload({ waitUntil: "networkidle" });
  await switchIs(page, "en", `${label} en, reloaded`);
}

/** At 1280px the switch comes before the back link and the pill (the course page's placement). */
async function wideOrder(page: Page, route: Route, who: string) {
  const label = `${who} ${route.path} at 1280px`;
  await page.setViewportSize({ width: 1280, height: 900 });
  try {
    await page.goto(route.path, { waitUntil: "networkidle" });
    await expect(group(page, "en"), `${label}: the switch is there in English`).toBeVisible();
    const g = await group(page, "en").boundingBox();
    expect(g, `${label}: the switch is visible`).not.toBeNull();
    expect(g!.height, `${label}: 44px high`).toBeGreaterThanOrEqual(44);
    const after: [string, Locator][] = [];
    // Every bar here has the back link to the course.
    after.push(["back link", bar(page).getByRole("link", { name: BACK.en, exact: true })]);
    if (route.pill) after.push(["pill", pill(page, "en")]);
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

/** Counts the lesson_start events the page posts to /api/events. */
function watchLessonStarts(page: Page): () => number {
  let n = 0;
  page.on("request", (req) => {
    if (req.method() === "POST" && new URL(req.url()).pathname === "/api/events" && (req.postData() ?? "").includes('"lesson_start"')) n++;
  });
  return () => n;
}

const attemptStore = (page: Page) => page.evaluate((key) => window.localStorage.getItem(key), ATTEMPTS_KEY);
const strip = (page: Page) => page.getByRole("progressbar");

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  for (const route of [FREE, PAID, SIGNIN, { path: RUN_COHORT, text: BACK, backLink: true }]) {
    test(`the switch on ${route.path}`, async ({ page, baseURL }) => {
      await oneRoute(page, baseURL, route, "signed out");
      await wideOrder(page, route, "signed out");
    });
  }

  test("/runs signed out: the sign-in card follows the switch", async ({ page, baseURL }) => {
    await setLang(page, baseURL, "ru");
    await page.goto(RUN_COHORT, { waitUntil: "networkidle" });
    await switchIs(page, "ru", "/runs f1a0 ru");
    await expect(page.getByText("Войдите, чтобы увидеть свои записи до и после")).toBeVisible();
    await expect(page.getByText(BEFORE_AFTER.ru, { exact: true })).toBeVisible();
  });

  test("gaps: typed gaps survive the switch, a held-back action too; a check's result survives it", async ({ page, baseURL }) => {
    const starts = watchLessonStarts(page);
    await setLang(page, baseURL, "en");
    await page.goto(GAPS, { waitUntil: "networkidle" });
    const gaps = page.locator('[data-testid="lesson-blocks"] input[type="text"]');
    await expect(gaps).toHaveCount(2);
    await gaps.nth(0).fill("go");
    const storeBefore = await attemptStore(page);
    await expect.poll(starts, { message: "the lesson's own lesson_start" }).toBe(1);

    await tapLang(page, "en", "ru");
    await switchIs(page, "ru", "gaps → ru");
    await expect(gaps.nth(0), "the typed gap").toHaveValue("go");
    await expect(page.getByRole("button", { name: "Проверить", exact: true })).toBeVisible();
    expect(await attemptStore(page), "no row from the switch").toBe(storeBefore);

    // The Server Action's response held back 3s: the learner types on meanwhile.
    let held = 0;
    await page.route("**/*", async (route) => {
      const req = route.request();
      if (req.method() === "POST" && req.headers()["next-action"]) {
        held++;
        await new Promise((r) => setTimeout(r, 3000));
      }
      await route.continue();
    });
    await tapLang(page, "ru", "en");
    // The pressed button moves at once (useOptimistic), before the strings do.
    await expect(page.getByRole("button", { name: "EN", exact: true })).toHaveAttribute("aria-pressed", "true");
    await gaps.nth(1).fill("on");
    await expect(page.getByRole("button", { name: "Check", exact: true }), "the strings change when the re-render lands").toBeVisible({ timeout: 10_000 });
    expect(held, "the switch's Server Action was held back").toBe(1);
    await page.unroute("**/*");
    await expect(gaps.nth(0)).toHaveValue("go");
    await expect(gaps.nth(1), "typed during the wait").toHaveValue("on");
    await switchIs(page, "en", "gaps held → en");

    // Check, then switch: the result and its feedback stay, and so do the strip's numbers.
    await page.getByRole("button", { name: "Check", exact: true }).tap();
    await expect(page.getByText("Lesson complete")).toBeVisible();
    const stripBefore = await strip(page).getAttribute("aria-valuenow");
    const score = await page.getByText(/^\d+%$/).first().textContent();
    const storeChecked = await attemptStore(page);
    await tapLang(page, "en", "ru");
    await switchIs(page, "ru", "gaps checked → ru");
    await expect(page.getByText("Урок пройден")).toBeVisible();
    expect(await page.getByText(/^\d+%$/).first().textContent(), "the score").toBe(score);
    expect(await strip(page).getAttribute("aria-valuenow"), "the strip's count").toBe(stripBefore);
    await expect(gaps.nth(0)).toHaveValue("go");
    await expect(page.getByRole("button", { name: "Проверить", exact: true }), "the checked card is not remounted").toHaveCount(0);
    await tapLang(page, "ru", "en");
    await switchIs(page, "en", "gaps checked → en");
    await expect(page.getByText("Lesson complete")).toBeVisible();
    expect(await strip(page).getAttribute("aria-valuenow")).toBe(stripBefore);

    expect(starts(), "no second lesson_start across the switches").toBe(1);
    expect(await attemptStore(page), "the store has the check's row and nothing more").toBe(storeChecked);
    expect(storeChecked, "the check wrote its row (the store is not compared empty)").not.toBe(storeBefore);
    await measure(page, "gaps checked en");
  });

  test("writing: a typed practice draft survives both switches", async ({ page, baseURL }) => {
    await setLang(page, baseURL, "en");
    await page.goto(WRITING, { waitUntil: "networkidle" });
    const area = page.locator("textarea").last();
    await area.fill("My draft about a short story.");
    await tapLang(page, "en", "ru");
    await switchIs(page, "ru", "writing → ru");
    await expect(area).toHaveValue("My draft about a short story.");
    await expect(area).toHaveAttribute("placeholder", "Напишите ответ здесь…");
    await expect(page.getByText("Письменное задание").first()).toBeVisible();
    await barFits(page, "writing ru");
    await measure(page, "writing ru");
    await tapLang(page, "ru", "en");
    await switchIs(page, "en", "writing → en");
    await expect(area).toHaveValue("My draft about a short story.");
    await expect(area).toHaveAttribute("placeholder", "Write your answer here…");
  });

  test("voice: a take recorded on the device survives the switch", async ({ page, baseURL }) => {
    // A microphone the engine can record from: an oscillator's stream.
    await page.addInitScript(() => {
      const md = navigator.mediaDevices as MediaDevices | undefined;
      if (!md) return;
      md.getUserMedia = async () => {
        const ctx = new AudioContext();
        const osc = ctx.createOscillator();
        const dest = ctx.createMediaStreamDestination();
        osc.connect(dest);
        osc.start();
        return dest.stream;
      };
    });
    await setLang(page, baseURL, "en");
    await page.goto(VOICE, { waitUntil: "networkidle" });
    const record = page.getByRole("button", { name: "Record", exact: true });
    const canRecord = await page.evaluate(() => typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices);
    if (!canRecord) console.log(`[${test.info().project.name}] voice: skipped, the engine has no MediaRecorder or mediaDevices here: not measured`);
    test.skip(!canRecord, `${test.info().project.name} has no MediaRecorder here: not measured`);
    await record.tap();
    const stop = page.getByRole("button", { name: "Stop", exact: true });
    const started = await stop.waitFor({ state: "visible", timeout: 5_000 }).then(() => true, () => false);
    if (!started) {
      const notice = await page.locator('[data-testid="lesson-blocks"] p').allInnerTexts();
      console.log(`[${test.info().project.name}] voice: skipped, recording did not start from the faked microphone (${notice.join(" | ").slice(0, 200)}): not measured`);
      test.skip(true, `${test.info().project.name} could not record from the faked microphone: not measured`);
    }
    await page.waitForTimeout(1200);
    await stop.tap();
    const takes = page.getByRole("list", { name: "Your takes" });
    await expect(takes.getByRole("listitem")).toHaveCount(1);
    await tapLang(page, "en", "ru");
    await switchIs(page, "ru", "voice → ru");
    await expect(page.getByRole("list", { name: "Ваши записи" }).getByRole("listitem"), "the take is still listed").toHaveCount(1);
    await expect(page.getByText("Голосовое задание").first()).toBeVisible();
    await barFits(page, "voice ru");
    await measure(page, "voice ru");
  });
});

test.describe("signed in as prog002", () => {
  test.use({ storageState: storageStatePath("prog002") });

  test(`the switch on ${FREE.path}`, async ({ page, baseURL }) => {
    await oneRoute(page, baseURL, FREE, "prog002");
    await wideOrder(page, { ...FREE, pill: true }, "prog002");
  });
});

test.describe("signed in as prog007", () => {
  test.use({ storageState: storageStatePath("prog007") });

  test(`the switch on ${RUN_FINAL}`, async ({ page, baseURL }) => {
    const route: Route = { path: RUN_FINAL, text: BACK, backLink: true };
    await oneRoute(page, baseURL, route, "prog007");
    await setLang(page, baseURL, "ru");
    await page.goto(RUN_FINAL, { waitUntil: "networkidle" });
    await expect(page.getByText(BEFORE_AFTER.ru, { exact: true })).toBeVisible();
    await setLang(page, baseURL, "en");
    await wideOrder(page, { ...route, pill: true }, "prog007");
  });
});

test.describe("the author's preview and Visitor view, as play006-editor", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  let session: Awaited<ReturnType<BrowserContext["cookies"]>> = [];
  let preview = "";
  let visitor = "";
  test.beforeAll(async ({ browser, baseURL }) => {
    const free = await smokeLesson("free-lesson");
    const paid = await smokeLesson("paid-lesson");
    preview = `/preview/lessons/${free.id}?version=${free.published}`;
    visitor = `/preview/lessons/${paid.id}/visitor`;
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    try {
      await signInThroughForm(await context.newPage(), baseURL ?? "", EDITOR, `is missing (password ${FIXTURE_PASSWORD}); seed the local stack`);
      session = await context.cookies();
    } finally {
      await context.close();
    }
  });

  test.beforeEach(async ({ page }) => {
    await page.context().addCookies(session);
  });

  test("the switch on the preview of free-lesson", async ({ page, baseURL }) => {
    const route: Route = { path: preview, text: BACK, backLink: true };
    await oneRoute(page, baseURL, route, "editor");
    await wideOrder(page, route, "editor");
    // The PreviewBar is Studio's and stays English.
    await setLang(page, baseURL, "ru");
    await page.goto(preview, { waitUntil: "networkidle" });
    await expect(page.getByText("Publish this version").or(page.getByText("Back to editor")).first()).toBeVisible();
  });

  test("the switch on the Visitor view of paid-lesson", async ({ page, baseURL }) => {
    const route: Route = { path: visitor, text: PAID.text };
    await oneRoute(page, baseURL, route, "editor");
    await wideOrder(page, route, "editor");
  });
});
