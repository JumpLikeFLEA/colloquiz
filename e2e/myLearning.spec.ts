/**
 * docs/decisions/0361, 0362: the My learning redesign on both phone engines at 360px with touch.
 * The header on all ten My learning routes, the EN/RU switch (saved across a reload, and keeping a
 * Quiz mode's state), the pill, /my's main block in its five states, the Notebook and Quiz blocks,
 * Keep Talking's two looks, and the sections that follow My courses.
 *
 * Signs in through the real login form in each test's own context, as the local-stack fixtures
 * (scripts/seed-local-fixtures.ts): the myl-* learners are one per main-block state; voc010-quiz has
 * eight playable words; staff-student-purchased has a purchase and a linked teacher (a thread).
 * Nothing here writes, except Study's "Still learning" on a word that is already being learnt.
 */

import { expect, test, type Page } from "@playwright/test";
import { PHONE_WIDTH } from "../playwright.config";
import { signInThroughForm } from "../scripts/fixtureSignIn";
import { SEED_HINT } from "../scripts/localServer";
import { headerSlack } from "./headerSlack";

const QUIZ = "voc010-quiz@example.com";
const UNDER_MIN = "voc002-learner@example.com";
const PURCHASED = "staff-student-purchased@example.com";
const EDITOR = "play006-editor@example.com";
const NEW = "onb-new-learner@example.com";
const FREE = "myl-free@example.com";
const START = "myl-start@example.com";
const DONE = "myl-done@example.com";
const THREE = "myl-three@example.com";
const NOTEBOOK = "prog007-learner@example.com";
const ENROLLED = "prog002-learner@example.com";
const MODES = ["study", "test", "match", "doors"] as const;

/** scripts/seed-local-fixtures.ts `QUIZ_WORDS`, phrase → translation (as e2e/dinoDoors.spec.ts). */
const WORDS: Record<string, string> = {
  "extraordinarily uncomfortable situations": "крайне неудобные ситуации",
  "to look forward to": "с нетерпением ждать чего-то приятного, что обязательно случится в ближайшем будущем, и радоваться ей",
  "a shame": "жаль",
  "check in": "заселиться",
  "No way!": "Да ладно!",
  towel: "полотенце",
  different: "другой",
  went: "поехал",
};

test.use({ storageState: { cookies: [], origins: [] } });

const signIn = (page: Page, baseURL: string | undefined, email: string) =>
  signInThroughForm(page, baseURL ?? "", email, `is missing on ${baseURL}: ${SEED_HINT}`);

async function setLang(page: Page, baseURL: string | undefined, lang: "en" | "ru") {
  await page.context().addCookies([{ name: "colloquiz_landing_lang", value: lang, url: baseURL ?? "" }]);
}

async function measure(page: Page, label: string) {
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  console.log(`[${test.info().project.name}] ${label}: scrollWidth/innerWidth ${m.sw}/${m.iw}`);
  expect(m.sw, `${label} scrolls sideways`).toBeLessThanOrEqual(PHONE_WIDTH);
}

/** Every item in the header has 8px or more to spare on its row (0252's rule). */
async function barFits(page: Page, label: string) {
  const rows = await headerSlack(page);
  expect(rows.length, `${label}: nothing measured in the header`).toBeGreaterThan(0);
  for (const r of rows) console.log(`[${test.info().project.name}] ${label} row ${r.row} ${r.items}: need ${r.need} / box ${r.box}, slack ${r.slack}`);
  expect(rows, `${label}: one row`).toHaveLength(1);
  for (const r of rows) expect(r.slack, `${label} row ${r.row}`).toBeGreaterThanOrEqual(8);
}

const header = (page: Page) => page.locator('header[data-bar="my"]');
const gear = (page: Page) => header(page).locator("[data-my-gear]");
const switchGroup = (page: Page, name: string) => header(page).getByRole("group", { name });

/**
 * The header's items in order, left to right: the logo, "All courses" (hidden at 360px), the
 * switch, the pill, the gear. Read from the DOM order and the boxes of what is visible.
 */
async function headerInOrder(page: Page, lang: "en" | "ru", label: string) {
  const names = lang === "en" ? { all: "All courses", sw: "Language", pill: "My learning", gear: "Settings" } : { all: "Все курсы", sw: "Язык", pill: "Моё обучение", gear: "Настройки" };
  const logo = header(page).getByRole("link", { name: "Floyd", exact: true });
  // Hidden below sm, so it is out of the accessibility tree there: found by its href and text.
  const all = header(page).locator('a[href="/courses"]', { hasText: names.all });
  const sw = switchGroup(page, names.sw);
  const pill = header(page).locator(`a[aria-label^="${names.pill}"], summary[aria-label^="${names.pill}"]`);
  await expect(logo, label).toBeVisible();
  await expect(all, `${label}: All courses is in the header`).toHaveCount(1);
  await expect(all, `${label}: All courses is hidden at 360px`).toBeHidden();
  await expect(sw, label).toBeVisible();
  await expect(pill, label).toBeVisible();
  await expect(gear(page), label).toBeVisible();
  await expect(gear(page)).toHaveAttribute("href", "/my/settings");
  await expect(gear(page)).toHaveAttribute("aria-label", names.gear);
  const order = await header(page).evaluate((h) => {
    const sel = ['[data-logo]', 'a[href="/courses"]', '[role="group"]', "a[aria-label][href='/my'], summary", "[data-my-gear]"];
    const els = sel.map((s) => h.querySelector(s));
    return els.map((e, i) => (i === 0 ? 0 : els[i - 1] && e ? (els[i - 1]!.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING ? 1 : -1) : -9));
  });
  expect(order, `${label}: logo, All courses, switch, pill, gear in DOM order`).toEqual([0, 1, 1, 1, 1]);
  const boxes = await Promise.all([logo, sw, pill, gear(page)].map((l) => l.boundingBox()));
  for (let i = 1; i < boxes.length; i++) expect(boxes[i]!.x, `${label}: item ${i} right of item ${i - 1}`).toBeGreaterThan(boxes[i - 1]!.x);
  for (const [i, b] of [sw, pill, gear(page)].entries()) expect((await b.boundingBox())!.height, `${label}: control ${i} is 44px high`).toBeGreaterThanOrEqual(44);
}

/** Presses RU in the header, reloads, and finds the Russian page; then back to EN. */
async function switchSurvivesReload(page: Page, label: string) {
  await switchGroup(page, "Language").getByRole("button", { name: "RU" }).tap();
  await expect(gear(page), `${label}: the strings follow the switch`).toHaveAttribute("aria-label", "Настройки");
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.locator("html")).toHaveAttribute("lang", "ru");
  await expect(gear(page)).toHaveAttribute("aria-label", "Настройки");
  await expect(switchGroup(page, "Язык").getByRole("button", { name: "RU" })).toHaveAttribute("aria-pressed", "true");
  await headerInOrder(page, "ru", `${label} ru`);
  await barFits(page, `${label} ru`);
  await measure(page, `${label} ru`);
  await switchGroup(page, "Язык").getByRole("button", { name: "EN" }).tap();
  await expect(gear(page)).toHaveAttribute("aria-label", "Settings");
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
}

async function everyRoute(page: Page, paths: string[]) {
  for (const path of paths) {
    await page.goto(path, { waitUntil: "networkidle" });
    expect(new URL(page.url()).pathname, `${path} stays put`).toBe(path);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await headerInOrder(page, "en", path);
    await barFits(page, `${path} en`);
    await measure(page, `${path} en`);
    await switchSurvivesReload(page, path);
  }
}

test.describe("the header and the switch on every My learning route", () => {
  test("/my, the Notebook, Settings, Messages and a thread", async ({ page, baseURL }) => {
    test.setTimeout(240_000);
    await signIn(page, baseURL, PURCHASED);
    await setLang(page, baseURL, "en");
    await page.goto("/my/messages", { waitUntil: "networkidle" });
    const thread = await page.locator('[data-messages="threads"] a').first().getAttribute("href");
    expect(thread, "the linked teacher's thread").toMatch(/^\/my\/messages\/[0-9a-f-]+$/);
    await everyRoute(page, ["/my", "/my/notebook", "/my/settings", "/my/messages", thread!]);
    await page.goto("/my/settings");
    await expect(gear(page)).toHaveAttribute("aria-current", "page");
    await page.goto(thread!);
    await expect(page.locator("[data-my-back]")).toHaveText("Messages");
    await expect(page.locator("[data-my-back]")).toHaveAttribute("href", "/my/messages");
  });

  test("the Quiz hub and its four modes", async ({ page, baseURL }) => {
    test.setTimeout(240_000);
    await signIn(page, baseURL, QUIZ);
    await setLang(page, baseURL, "en");
    await everyRoute(page, ["/my/quiz", ...MODES.map((m) => `/my/quiz/${m}`)]);
    for (const mode of MODES) {
      await page.goto(`/my/quiz/${mode}`);
      await expect(page.locator("[data-my-back]")).toHaveText("Quiz");
      await expect(page.locator("[data-my-back]")).toHaveAttribute("href", "/my/quiz");
    }
  });
});

test.describe("switching language keeps a Quiz mode's state", () => {
  test.beforeEach(async ({ page, baseURL }) => {
    await signIn(page, baseURL, QUIZ);
    await setLang(page, baseURL, "en");
  });

  const toRu = async (page: Page) => {
    await switchGroup(page, "Language").getByRole("button", { name: "RU" }).tap();
    await expect(gear(page)).toHaveAttribute("aria-label", "Настройки");
  };

  test("Study keeps its card count", async ({ page }) => {
    await page.goto("/my/quiz/study", { waitUntil: "networkidle" });
    const count = page.locator('[data-study="count"]');
    const total = Number(((await count.textContent()) ?? "").split(" of ")[1]);
    await page.locator('[data-study="player"] button[data-side="front"]').tap();
    await page.getByRole("button", { name: /^Still learning/ }).tap();
    await expect(count).toHaveText(`2 of ${total}`);
    await toRu(page);
    await expect(count).toHaveText(`2 из ${total}`);
  });

  test("Test keeps its question number and its score", async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto("/my/quiz/test", { waitUntil: "networkidle" });
    const player = page.locator('[data-test="player"]');
    let right = 0;
    const answerOne = async () => {
      const input = player.locator("input");
      if ((await input.count()) > 0) {
        await input.fill("zzz");
        await input.press("Enter");
      } else {
        await player.locator("button:enabled").first().tap();
      }
      const feedback = page.locator('[data-test="feedback"]');
      await expect(feedback).toBeVisible();
      if ((await feedback.getAttribute("data-correct")) === "true") right += 1;
    };
    await answerOne();
    const total = Number(((await player.locator("div").first().textContent()) ?? "").split(" of ")[1]);
    await page.getByRole("button", { name: "Next" }).tap();
    await expect(player.locator("div").first()).toHaveText(`Question 2 of ${total}`);
    await toRu(page);
    await expect(player.locator("div").first()).toHaveText(`Вопрос 2 из ${total}`);
    for (let i = 2; i <= total; i++) {
      await answerOne();
      // Next, or See the score on the last question: the player's last button.
      await player.locator("button").last().tap();
    }
    await expect(page.locator('[data-test="done"] h2').first()).toHaveText(`Верно: ${right} из ${total}`);
  });

  test("Match keeps its matched pairs", async ({ page }) => {
    await page.goto("/my/quiz/match", { waitUntil: "networkidle" });
    const en = page.locator('[data-match="board"] button[data-side="en"]').first();
    const pair = ((await en.getAttribute("data-tile")) ?? "").slice(3);
    await en.tap();
    await page.locator(`[data-match="board"] button[data-tile="ru:${pair}"]`).tap();
    const count = page.locator('[data-match="count"]');
    await expect(count).toHaveText("1 of 6 pairs");
    await toRu(page);
    await expect(count).toHaveText("1 из 6 пар");
  });

  test("Dino Doors keeps its door number", async ({ page }) => {
    await page.goto("/my/quiz/doors", { waitUntil: "networkidle" });
    const phase = () => page.locator(".dd-scene").getAttribute("data-phase");
    await expect.poll(phase, { timeout: 10_000 }).toBe("ask");
    const word = (await page.locator('[data-doors="word"]').textContent()) ?? "";
    const right = (await page.locator(".dd-label").allTextContents()).indexOf(WORDS[word]);
    expect(right).toBeGreaterThanOrEqual(0);
    await page.locator(".dd-door").nth(right).locator("button").tap();
    const count = page.locator('[data-doors="count"]');
    await expect(count).toHaveText("1 of 6");
    await expect.poll(phase, { timeout: 10_000 }).toBe("ask");
    await toRu(page);
    await expect(count).toHaveText("1 из 6");
    await expect(page.locator('[data-doors="word"]')).not.toHaveText(word);
  });
});

test.describe("the pill", () => {
  test("a learner's is the avatar only at 360px, named My learning, and no page links to Studio", async ({ page, baseURL }) => {
    await signIn(page, baseURL, PURCHASED);
    for (const [lang, name] of [
      ["en", "My learning"],
      ["ru", "Моё обучение"],
    ] as const) {
      await setLang(page, baseURL, lang);
      for (const path of ["/my", "/courses", "/my/notebook"]) {
        await page.goto(path, { waitUntil: "networkidle" });
        const pill = page.getByRole("link", { name, exact: true });
        await expect(pill, `${path} ${lang}`).toBeVisible();
        await expect(pill).toHaveAttribute("href", "/my");
        const box = (await pill.boundingBox())!;
        console.log(`[${test.info().project.name}] pill on ${path} ${lang}: ${box.width}x${box.height}`);
        expect(box.width, "avatar only").toBeLessThanOrEqual(48);
        await expect(pill.getByText(name, { exact: true })).toBeHidden();
        await expect(page.locator('a[href="/studio"], a[href^="/studio/"]')).toHaveCount(0);
      }
    }
  });

  test("an editor's opens a menu with My learning and Studio", async ({ page, baseURL }) => {
    await signIn(page, baseURL, EDITOR);
    await setLang(page, baseURL, "en");
    await page.goto("/my", { waitUntil: "networkidle" });
    const menu = page.locator("header [data-account-menu]");
    await expect(menu.locator("summary")).toHaveAttribute("aria-label", "My learning");
    await expect(menu.getByRole("link", { name: "Studio" })).toBeHidden();
    await menu.locator("summary").tap();
    await expect(menu.getByRole("link", { name: "My learning" })).toHaveAttribute("href", "/my");
    await expect(menu.getByRole("link", { name: "Studio" })).toHaveAttribute("href", "/studio");
    await measure(page, "/my editor menu open");
    // The Studio row left the page body: the menu's is the one link to Studio.
    await expect(page.locator('a[href="/studio"]')).toHaveCount(1);
    await expect(page.locator('[data-my="studio"]')).toHaveCount(0);
  });
});

/** The blocks of /my in page order, by their data-my names. */
async function blocks(page: Page): Promise<string[]> {
  return page.locator("main [data-my]").evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.my!));
}

test.describe("/my's main block and its order", () => {
  for (const [email, state, kt] of [
    [NEW, "new", "locked"],
    [FREE, "continue", "locked"],
    [START, "start", "open"],
    [DONE, "choose", "open"],
    [THREE, "continue", "open"],
    [PURCHASED, null, "open"],
  ] as const) {
    test(`${email}: ${state ?? "its"} main block, Keep Talking ${kt}`, async ({ page, baseURL }) => {
      await signIn(page, baseURL, email);
      for (const lang of ["en", "ru"] as const) {
        await setLang(page, baseURL, lang);
        await page.goto("/my", { waitUntil: "networkidle" });
        const main = page.locator('[data-my="main"]');
        if (state) await expect(main).toHaveAttribute("data-main", state);
        await expect(page.locator(`[data-keep-talking="${kt}"]`)).toHaveCount(1);
        const order = await blocks(page);
        console.log(`[${test.info().project.name}] ${email} ${lang}: ${order.join(", ")}`);
        const at = (name: string) => order.indexOf(name);
        expect(at("main")).toBe(0);
        if (kt === "open") expect(at("keep-talking"), "the dark block right after the main block").toBe(1);
        else expect(at("keep-talking"), "the grey block after Notebook + Quiz").toBeGreaterThan(Math.max(at("notebook"), at("quiz")));
        // One element in the tab order in either look: "Start talking" to the game (0366; the record
        // visual links there too, with tabIndex -1), or "Choose a course".
        const focusable = await page
          .locator('[data-my="keep-talking"]')
          .evaluate((el) => [...el.querySelectorAll<HTMLElement>("a, button, [tabindex], input, summary")].filter((e) => e.tabIndex >= 0).map((e) => e.textContent?.trim()));
        expect(focusable).toEqual(
          kt === "open" ? [lang === "en" ? "Start talking" : "Начать говорить"] : [lang === "en" ? "Choose a course" : "Выбрать курс"],
        );
        await measure(page, `/my ${email} ${lang}`);
      }
    });
  }

  test("three courses: Continue is the one opened last that is not finished, and My courses follows the order", async ({ page, baseURL }) => {
    await signIn(page, baseURL, THREE);
    await setLang(page, baseURL, "en");
    await page.goto("/my", { waitUntil: "networkidle" });
    const main = page.locator('[data-my="main"]');
    await expect(main.locator("h2")).toHaveText("Small Talk Basics");
    await expect(main).toContainText("Lesson 3 of 4");
    await expect(main.locator("[data-segment]")).toHaveCount(4);
    expect(await main.locator("[data-segment]").evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.segment))).toEqual(["done", "done", "current", "todo"]);
    await expect(main.getByRole("link", { name: "Continue the lesson" })).toHaveAttribute("href", "/courses/myl-small-talk/lesson-3");
    const cards = page.locator('[data-my="my-courses"] li');
    expect(await cards.evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.courseStatus))).toEqual(["in_progress", "not_started", "finished"]);
    await expect(cards.nth(1)).toContainText("Travel Phrases");
    await expect(cards.nth(1)).toContainText("Not started");
    await expect(cards.nth(2)).toContainText("Phrasal Verbs in a Week");
    await expect(cards.nth(2)).toContainText("Finished");
    // Two cards per row at 360px.
    const [a, b] = await Promise.all([cards.nth(0).boundingBox(), cards.nth(1).boundingBox()]);
    expect(Math.abs(a!.y - b!.y)).toBeLessThan(1);
    await expect(page.locator('[data-my="my-courses"]').getByRole("link", { name: "All courses" })).toHaveAttribute("href", "/courses");
  });

  test("Start opens the purchased course's first lesson; Choose and New go to the catalogue", async ({ page, baseURL }) => {
    await signIn(page, baseURL, START);
    await setLang(page, baseURL, "en");
    await page.goto("/my", { waitUntil: "networkidle" });
    const main = page.locator('[data-my="main"]');
    await expect(main.getByRole("link", { name: "Start the course" })).toHaveAttribute("href", "/courses/myl-travel/lesson-1");
    await expect(main.locator("[data-segment]")).toHaveCount(0);
    await expect(page.locator('[data-my="my-courses"]')).toHaveCount(0);
  });

  for (const [email, links] of [
    [NEW, [["Start for free", "/start"], ["Browse courses", "/courses"]]],
    [DONE, [["Browse courses", "/courses"]]],
  ] as const) {
    test(`${email === NEW ? "New" : "Choose"} goes to the catalogue`, async ({ page, baseURL }) => {
      await signIn(page, baseURL, email);
      await setLang(page, baseURL, "en");
      await page.goto("/my", { waitUntil: "networkidle" });
      const main = page.locator('[data-my="main"]');
      expect(await main.getByRole("link").evaluateAll((els) => els.map((e) => [e.textContent, e.getAttribute("href")]))).toEqual(links.map((l) => [...l]));
      await expect(page.locator("h1")).toHaveText(email === NEW ? "Hi!" : "Welcome back!");
    });
  }
});

test.describe("the Notebook block", () => {
  test("two tabs named as on /my/notebook, at most 4 words and 3 fixes, a fix's quote struck, no navigation", async ({ page, baseURL }) => {
    await signIn(page, baseURL, NOTEBOOK);
    for (const [lang, names] of [
      ["en", ["Vocabulary", "Fixes"]],
      ["ru", ["Словарь", "Ошибки"]],
    ] as const) {
      await setLang(page, baseURL, lang);
      await page.goto("/my/notebook", { waitUntil: "networkidle" });
      for (const n of names) await expect(page.getByRole("link", { name: new RegExp(`^${n}`) }).first(), `/my/notebook names ${n}`).toBeVisible();
      await page.goto("/my", { waitUntil: "networkidle" });
      const group = page.getByRole("group", { name: "Notebook" });
      expect(await group.getByRole("button").allTextContents()).toEqual([...names]);
      await expect(group.getByRole("button", { name: names[0] })).toHaveAttribute("aria-pressed", "true");
      const block = page.locator('[data-my="notebook"]');
      const words = await block.locator('[data-preview-row="word"]').count();
      const fixes = await block.locator('[data-preview-row="fix"]').count();
      console.log(`[${test.info().project.name}] notebook preview ${lang}: ${words} words, ${fixes} fixes`);
      expect(words).toBeLessThanOrEqual(4);
      expect(fixes).toBeGreaterThan(0);
      expect(fixes).toBeLessThanOrEqual(3);
      const before = page.url();
      await group.getByRole("button", { name: names[1] }).tap();
      await expect(group.getByRole("button", { name: names[1] })).toHaveAttribute("aria-pressed", "true");
      await expect(block.locator('[data-preview-panel="fixes"]')).toBeVisible();
      await expect(block.locator('[data-preview-panel="vocabulary"]')).toBeHidden();
      await expect(block.locator('[data-preview-row="fix"] s').first()).toBeVisible();
      expect(page.url()).toBe(before);
      await expect(block.getByRole("link", { name: lang === "en" ? "Open Notebook" : "Открыть Notebook" })).toHaveAttribute("href", "/my/notebook");
    }
  });

  test("an empty tab shows its hint", async ({ page, baseURL }) => {
    await signIn(page, baseURL, NEW);
    await setLang(page, baseURL, "en");
    await page.goto("/my", { waitUntil: "networkidle" });
    const block = page.locator('[data-my="notebook"]');
    await expect(block.locator('[data-preview-panel="vocabulary"]')).toContainText("See a useful word in a lesson?");
    await page.getByRole("group", { name: "Notebook" }).getByRole("button", { name: "Fixes" }).tap();
    await expect(block.locator('[data-preview-panel="fixes"]')).toContainText("Record your voice in a lesson");
  });
});

test.describe("the Quiz block", () => {
  test("with every mode open, each goes straight to its mode", async ({ page, baseURL }) => {
    await signIn(page, baseURL, QUIZ);
    await setLang(page, baseURL, "en");
    await page.goto("/my", { waitUntil: "networkidle" });
    const block = page.locator('[data-my="quiz"]');
    for (const mode of MODES) await expect(block.locator(`[data-quiz-mode="${mode}"]`)).toHaveAttribute("href", `/my/quiz/${mode}`);
    await expect(block.getByRole("link", { name: "Open the Quiz" })).toHaveAttribute("href", "/my/quiz");
    await expect(block).toContainText(/Practise the \d+ words you saved/);
    // This learner has eight words: the Notebook block lists the newest 4.
    await expect(page.locator('[data-my="notebook"] [data-preview-row="word"]')).toHaveCount(4);
  });

  test("a mode below its minimum links to the hub", async ({ page, baseURL }) => {
    await signIn(page, baseURL, UNDER_MIN);
    await setLang(page, baseURL, "en");
    await page.goto("/my", { waitUntil: "networkidle" });
    const block = page.locator('[data-my="quiz"]');
    const n = Number(await block.getAttribute("data-quiz-words"));
    console.log(`[${test.info().project.name}] ${UNDER_MIN}: ${n} playable words`);
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThan(4);
    await expect(block.locator('[data-quiz-mode="study"]')).toHaveAttribute("href", "/my/quiz/study");
    for (const mode of ["test", "match", "doors"]) await expect(block.locator(`[data-quiz-mode="${mode}"]`)).toHaveAttribute("href", "/my/quiz");
  });

  test("with no words there are no mode links and no Open the Quiz", async ({ page, baseURL }) => {
    await signIn(page, baseURL, FREE);
    await setLang(page, baseURL, "en");
    await page.goto("/my", { waitUntil: "networkidle" });
    const block = page.locator('[data-my="quiz"]');
    await expect(block).toHaveAttribute("data-quiz-words", "0");
    await expect(block.getByRole("link")).toHaveCount(0);
  });
});

/** WCAG contrast of two CSS colours, resolved by the browser through a canvas. */
async function lockedContrast(page: Page): Promise<number> {
  return page.evaluate(() => {
    const rgb = (css: string) => {
      const c = document.createElement("canvas").getContext("2d")!;
      c.fillStyle = css;
      c.fillRect(0, 0, 1, 1);
      return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const lum = ([r, g, b]: number[]) => {
      const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const text = document.querySelector<HTMLElement>("[data-my-locked-text]")!;
    const block = document.querySelector<HTMLElement>('[data-keep-talking="locked"]')!;
    const [a, b] = [lum(rgb(getComputedStyle(text).color)), lum(rgb(getComputedStyle(block).backgroundColor))];
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });
}

test("the locked text is 4.5:1 or more in light and in dark; the dino stops under reduced motion", async ({ page, baseURL }) => {
  await signIn(page, baseURL, NEW);
  await setLang(page, baseURL, "en");
  await page.goto("/my", { waitUntil: "networkidle" });
  const light = await lockedContrast(page);
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  const dark = await lockedContrast(page);
  await page.evaluate(() => document.documentElement.classList.remove("dark"));
  console.log(`[${test.info().project.name}] locked Keep Talking text contrast: light ${light.toFixed(2)}:1, dark ${dark.toFixed(2)}:1`);
  expect(light).toBeGreaterThanOrEqual(4.5);
  expect(dark).toBeGreaterThanOrEqual(4.5);

  const animation = () => page.locator('[data-my="main"] [data-my-float]').evaluate((el) => getComputedStyle(el).animationName);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  expect(await animation(), "the positive control: the dino floats").toBe("dd-bob");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload({ waitUntil: "networkidle" });
  const reduced = await animation();
  console.log(`[${test.info().project.name}] dino animation-name under reduced motion: ${reduced}`);
  expect(reduced).toBe("none");
});

for (const [email, expected] of [
  [ENROLLED, ["feedback"]],
  [THREE, ["homework", "messages"]],
] as const) {
  test(`for ${email === ENROLLED ? "an enrolled" : "a linked"} learner, ${expected.join(" and ")} come after My courses`, async ({ page, baseURL }) => {
    await signIn(page, baseURL, email);
    await setLang(page, baseURL, "en");
    await page.goto("/my", { waitUntil: "networkidle" });
    const order = await blocks(page);
    console.log(`[${test.info().project.name}] ${email}: ${order.join(", ")}`);
    expect(order).toContain("my-courses");
    for (const s of expected) expect(order, `${email} has a ${s} section`).toContain(s);
    for (const s of ["homework", "messages", "feedback"]) if (order.includes(s)) expect(order.indexOf(s)).toBeGreaterThan(order.indexOf("my-courses"));
  });
}

test("at 1280px the /my column is 1040px or less", async ({ page, baseURL }) => {
  await signIn(page, baseURL, THREE);
  await setLang(page, baseURL, "en");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/my", { waitUntil: "networkidle" });
  const w = await page.locator('[data-my="main"]').evaluate((el) => el.parentElement!.getBoundingClientRect().width);
  const header = await page.locator('header[data-bar="my"]').evaluate((el) => el.getBoundingClientRect().width);
  console.log(`[${test.info().project.name}] /my at 1280px: column ${w}px, header ${header}px`);
  expect(w).toBeLessThanOrEqual(1040);
  await expect(page.locator('header[data-bar="my"]').getByRole("link", { name: "All courses" })).toBeVisible();
  await expect(page.locator('header[data-bar="my"]').getByRole("link", { name: "My learning" }).getByText("My learning")).toBeVisible();
  // Notebook and Quiz side by side from ~860px.
  const [nb, quiz] = await Promise.all([page.locator('[data-my="notebook"]').boundingBox(), page.locator('[data-my="quiz"]').boundingBox()]);
  expect(Math.abs(nb!.y - quiz!.y)).toBeLessThan(1);
  expect(Math.abs(nb!.width - quiz!.width)).toBeLessThan(1);
});
