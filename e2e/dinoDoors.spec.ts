/**
 * docs/decisions/0357: Dino Doors at /my/quiz/doors, the Quiz's fourth mode, on both phone engines
 * at 360px with touch. Signs in through the real login form as the quiz fixture learner
 * (voc010-quiz, eight translated words, scripts/seed-local-fixtures.ts `QUIZ_WORDS`), in each test's
 * own context; nothing the game does is written, so the account is the same after every run.
 *
 * The page does not say which door is right (in `ask` both doors carry the same classes), so the
 * spec carries the fixture's words and reads the right door from the labels.
 */

import { expect, test, type Page } from "@playwright/test";
import { PHONE_WIDTH } from "../playwright.config";
import { signInThroughForm } from "../scripts/fixtureSignIn";
import { SEED_HINT } from "../scripts/localServer";

const LEARNER = "voc010-quiz@example.com";
const UNDER_MIN = "voc002-learner@example.com";

/** scripts/seed-local-fixtures.ts `QUIZ_WORDS`, phrase → translation. */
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

async function measure(page: Page, label: string) {
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  console.log(`[${test.info().project.name}] ${label}: scrollWidth/innerWidth ${m.sw}/${m.iw}`);
  expect(m.sw, `${label} scrolls sideways`).toBeLessThanOrEqual(PHONE_WIDTH);
  expect(m.iw).toBe(PHONE_WIDTH);
}

/** Console errors that say React could not hydrate the server's HTML. */
function watchHydration(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" && /hydrat/i.test(m.text())) errors.push(m.text());
  });
  page.on("pageerror", (e) => {
    if (/hydrat/i.test(e.message)) errors.push(e.message);
  });
  return errors;
}

const scene = (page: Page) => page.locator(".dd-scene");
const phase = (page: Page) => scene(page).getAttribute("data-phase");
const statusText = (page: Page) => page.locator('[data-doors="status-text"]');
const count = (page: Page) => page.locator('[data-doors="count"]');
const doorButton = (page: Page, d: number) => page.locator(".dd-door").nth(d).locator("button");

async function waitForAsk(page: Page) {
  await expect.poll(() => phase(page), { timeout: 10_000 }).toBe("ask");
}

/** The word on the cloud, and the right door read from the labels (top 0, bottom 1). */
async function current(page: Page): Promise<{ word: string; right: 0 | 1 }> {
  const word = (await page.locator('[data-doors="word"]').textContent()) ?? "";
  const labels = await page.locator(".dd-label").allTextContents();
  const right = labels.indexOf(WORDS[word]);
  expect(right, `the right translation of "${word}" is on a door`).toBeGreaterThanOrEqual(0);
  return { word, right: right as 0 | 1 };
}

/** At an ask state: the cloud word inside the cloud, each label inside its door, and the size floors. */
async function textFits(page: Page, label: string) {
  const m = await page.evaluate(() => {
    const inside = (a: DOMRect, b: DOMRect) => a.left >= b.left - 0.5 && a.right <= b.right + 0.5 && a.top >= b.top - 0.5 && a.bottom <= b.bottom + 0.5;
    const cloud = document.querySelector(".dd-cloud svg")!.getBoundingClientRect();
    const wordEl = document.querySelector<HTMLElement>('[data-doors="word"]')!;
    const doors = [...document.querySelectorAll(".dd-door")].map((d) => {
      const b = d.querySelector("button")!.getBoundingClientRect();
      const l = d.querySelector<HTMLElement>(".dd-label")!;
      return { inside: inside(l.getBoundingClientRect(), b), size: parseFloat(getComputedStyle(l).fontSize), bottom: b.bottom, top: b.top };
    });
    return { word: wordEl.textContent, wordInside: inside(wordEl.getBoundingClientRect(), cloud), wordSize: parseFloat(getComputedStyle(wordEl).fontSize), doors };
  });
  console.log(`[${test.info().project.name}] ${label} "${m.word}": cloud ${m.wordInside} ${m.wordSize}px; doors ${m.doors.map((d) => `${d.inside} ${d.size}px`).join(", ")}`);
  expect(m.wordInside, `${label}: the cloud word is inside the cloud`).toBe(true);
  expect(m.wordSize).toBeGreaterThanOrEqual(12);
  expect(m.doors).toHaveLength(2);
  for (const d of m.doors) {
    expect(d.inside, `${label}: a door label is inside its door`).toBe(true);
    expect(d.size).toBeGreaterThanOrEqual(11);
  }
  expect(m.doors[0].bottom, `${label}: the doors do not overlap`).toBeLessThanOrEqual(m.doors[1].top);
}

/** In `ask` nothing on the page tells the doors apart but their labels. */
async function doorsLookAlike(page: Page) {
  const classes = await page.locator(".dd-door").evaluateAll((els) =>
    els.map((el) => ({ door: el.className, button: el.querySelector("button")!.className, attrs: [el.hasAttribute("data-open"), el.hasAttribute("data-bad")] })),
  );
  expect(classes[0]).toEqual(classes[1]);
}

/** The words through their door so far, from "N of 6". */
async function done(page: Page): Promise<number> {
  return Number(((await count(page).textContent()) ?? "").split(" ")[0]);
}

/**
 * Plays every remaining word right through to the end, checking each ask. A word whose right door
 * is on `keys.want`'s key is answered by that key (keys 1 and 2 pick the top and bottom door), the
 * rest by a tap. Returns the words seen, in order.
 */
async function playRest(page: Page, label: string, keys?: { used: Set<string> }): Promise<string[]> {
  const seen: string[] = [];
  while ((await page.locator('[data-doors="end"]').count()) === 0) {
    await waitForAsk(page);
    const before = await done(page);
    const { word, right } = await current(page);
    seen.push(word);
    await textFits(page, `${label} ask ${seen.length}`);
    const key = right === 0 ? "1" : "2";
    if (keys && !keys.used.has(key)) {
      keys.used.add(key);
      await page.keyboard.press(key);
    } else {
      await doorButton(page, right).click();
    }
    await expect(statusText(page)).toHaveText(`Yes! ${word} = ${WORDS[word]}`);
    await expect
      .poll(async () => (await page.locator('[data-doors="end"]').count()) > 0 || ((await done(page)) === before + 1 && (await phase(page)) === "ask"), { timeout: 10_000 })
      .toBe(true);
  }
  return seen;
}

test.describe("signed in as the quiz learner", () => {
  test.beforeEach(async ({ page, baseURL }) => {
    await signInThroughForm(page, baseURL ?? "", LEARNER, `is missing on ${baseURL}: ${SEED_HINT}`);
  });

  test("a flight with one miss: statuses, the count, a double tap, keys 1 and 2, the end, Fly again", async ({ page }) => {
    // Two flights at the owner's pace: about 1.4 s a right answer and 3.3 s a miss, plus the waits.
    // A rare extra flight for keys 1 and 2 (below) adds about 15 s each.
    test.setTimeout(180_000);
    const hydration = watchHydration(page);
    await page.goto("/my/quiz/doors", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { level: 1, name: "Dino Doors" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Dino Doors game" })).toBeVisible();
    await waitForAsk(page);
    await measure(page, "/my/quiz/doors ask");
    await expect(statusText(page)).toHaveText("Which door is it?");
    await expect(count(page)).toHaveText("0 of 6");
    await doorsLookAlike(page);
    await textFits(page, "t=0 ask 1");
    await expect(doorButton(page, 0)).toHaveAttribute("aria-keyshortcuts", "1");
    await expect(doorButton(page, 1)).toHaveAttribute("aria-keyshortcuts", "2");
    await expect(page.locator('[data-doors="word"]')).toHaveAttribute("lang", "en");
    await expect(page.locator(".dd-label").first()).toHaveAttribute("lang", "ru");

    // Word 1: a double tap on the right door counts once.
    const first = await current(page);
    await doorButton(page, first.right).dblclick();
    await expect(statusText(page)).toHaveText(`Yes! ${first.word} = ${WORDS[first.word]}`);
    await expect(doorButton(page, first.right)).toHaveAttribute("aria-disabled", "true");
    await waitForAsk(page);
    await expect(count(page)).toHaveText("1 of 6");
    await expect(statusText(page)).toHaveText("Which door is it?");
    await doorsLookAlike(page);

    // Word 2: the deliberate miss, by the wrong door's key (1 is the top door, 2 the bottom).
    await textFits(page, "t=0 ask 2");
    const missed = await current(page);
    const wrong = (1 - missed.right) as 0 | 1;
    const keys = { used: new Set<string>([wrong === 0 ? "1" : "2"]) };
    // With a modifier the key does nothing.
    await page.keyboard.press(wrong === 0 ? "Control+1" : "Control+2");
    await page.waitForTimeout(300);
    expect(await phase(page)).toBe("ask");
    await page.keyboard.press(wrong === 0 ? "1" : "2");
    await expect(scene(page)).toHaveAttribute("data-to", String(wrong));
    await expect(statusText(page)).toHaveText(`Not this one. ${missed.word} = ${WORDS[missed.word]}`);
    // Each half of the pair is in its own language, for the screen reader's voice.
    await expect(statusText(page).locator('[lang="en"]')).toHaveText(missed.word);
    await expect(statusText(page).locator('[lang="ru"]')).toHaveText(WORDS[missed.word]);
    const tapped = page.locator(".dd-door").nth(wrong);
    const other = page.locator(".dd-door").nth(missed.right);
    await expect(tapped.locator('.dd-badge[data-mark="cross"]')).toBeVisible();
    await expect(other.locator('.dd-badge[data-mark="check"]')).toBeVisible({ timeout: 5_000 });
    await expect(tapped.locator(".dd-badge")).toBeVisible();
    // The wrong text stays until the next word, and the count does not move.
    await expect(statusText(page)).toHaveText(`Not this one. ${missed.word} = ${WORDS[missed.word]}`);
    await expect(count(page)).toHaveText("1 of 6");
    await waitForAsk(page);
    await expect(count(page)).toHaveText("1 of 6");
    await expect(statusText(page)).toHaveText("Which door is it?");

    const rest = await playRest(page, "t=0 after the miss", keys);
    // Words 3 to 6, then the missed word, last.
    expect(rest).toHaveLength(5);
    expect(rest[rest.length - 1]).toBe(missed.word);

    const end = page.locator('[data-doors="end"]');
    await expect(end.getByRole("heading", { level: 2, name: "All doors open!" })).toBeFocused();
    await expect(statusText(page)).toHaveText("Landed safely");
    await expect(count(page)).toHaveText("6 of 6");
    await expect(page.locator('[data-doors="result"]')).toHaveText(`5 of 6 on the first try. Look again at: ${missed.word}`);
    await expect(page.getByRole("link", { name: "Study" })).toHaveAttribute("href", "/my/quiz/study?again=1");
    await expect(page.getByRole("link", { name: "Back to the Quiz" })).toHaveAttribute("href", "/my/quiz");
    await measure(page, "/my/quiz/doors end");

    await page.getByRole("link", { name: "Fly again" }).click();
    await expect(page).toHaveURL(/\/my\/quiz\/doors\?t=1$/);
    await waitForAsk(page);
    await expect(count(page)).toHaveText("0 of 6");
    const again = await playRest(page, "t=1", keys);
    expect(again).toHaveLength(6);
    await expect(page.locator('[data-doors="result"]')).toHaveText("All 6 on the first try.");
    // The miss used one key; the other answers the first right door on its side. The sides are
    // seeded per day, so on about 1 day in 2048 no right door falls there in these two flights:
    // fly again until one does (each extra flight cuts the odds 64-fold) rather than fail on the draw.
    for (let t = 2; keys.used.size < 2 && t <= 4; t++) {
      await page.getByRole("link", { name: "Fly again" }).click();
      await expect(page).toHaveURL(new RegExp(`/my/quiz/doors\\?t=${t}$`));
      await playRest(page, `t=${t}`, keys);
    }
    expect([...keys.used].sort(), "both keys answered a door").toEqual(["1", "2"]);
    expect(hydration, "hydration errors").toEqual([]);
  });

  test("the longest texts fit at every width 0357 measured", async ({ page }) => {
    // 0357 Decided unattended 1-2: the 100-character translation and the 40-character phrase. A
    // flight draws six of the fixture's eight words by the day's seed, so attempts are walked
    // until a flight has each; then every width is measured in the same ask state.
    test.setTimeout(240_000);
    const longest = ["to look forward to", "extraordinarily uncomfortable situations"];
    for (const target of longest) {
      let found = false;
      for (let t = 0; t < 10 && !found; t++) {
        await page.setViewportSize({ width: PHONE_WIDTH, height: 780 });
        await page.goto(`/my/quiz/doors?t=${t}`, { waitUntil: "networkidle" });
        while ((await page.locator('[data-doors="end"]').count()) === 0) {
          await waitForAsk(page);
          const { word, right } = await current(page);
          if (word === target) {
            found = true;
            break;
          }
          const before = await done(page);
          await doorButton(page, right).click();
          await expect.poll(async () => (await page.locator('[data-doors="end"]').count()) > 0 || ((await done(page)) === before + 1 && (await phase(page)) === "ask"), { timeout: 10_000 }).toBe(true);
        }
      }
      expect(found, `a flight within ten attempts shows "${target}"`).toBe(true);
      for (const width of [360, 641, 700, 760, 1024, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        const g = await page.evaluate(() => {
          const [a, b] = [...document.querySelectorAll(".dd-door button")].map((d) => d.getBoundingClientRect());
          const labels = [...document.querySelectorAll(".dd-label")].map((l) => Math.round(l.getBoundingClientRect().height));
          return { labels, gap: Math.round(b.top - a.bottom) };
        });
        console.log(`[${test.info().project.name}] "${target}" at ${width}px: label heights ${g.labels.join("/")}px, doors ${g.gap}px apart`);
        await textFits(page, `"${target}" at ${width}px`);
      }
    }
  });

  test.describe("reduced motion", () => {
    test.use({ reducedMotion: "reduce" });

    test("nothing animates, the trail stays still, and the flight completes", async ({ page }) => {
      test.setTimeout(60_000);
      await page.goto("/my/quiz/doors", { waitUntil: "networkidle" });
      await waitForAsk(page);
      const trail = () => page.locator(".dd-trail path").first().getAttribute("d");
      const before = await trail();
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      expect(await trail()).toBe(before);

      const { right } = await current(page);
      await doorButton(page, (1 - right) as 0 | 1).click();
      expect(await scene(page).evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
      await expect(page.locator('.dd-badge[data-mark="cross"]').locator("visible=true")).toHaveCount(1);
      expect(await scene(page).evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
      await waitForAsk(page);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      expect(await trail()).toBe(before);
      await playRest(page, "reduced");
      await expect(page.getByRole("heading", { level: 2, name: "All doors open!" })).toBeFocused();
      await expect(page.locator('[data-doors="result"]')).toContainText("5 of 6 on the first try.");
    });
  });

  test("the saved Russian choice gives the Russian chrome", async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: "colloquiz_landing_lang", value: "ru", url: baseURL! }]);
    await page.goto("/my/quiz/doors", { waitUntil: "networkidle" });
    // 0362: the mode's name is never translated.
    await expect(page.getByRole("heading", { level: 1, name: "Dino Doors" })).toBeVisible();
    await waitForAsk(page);
    await expect(statusText(page)).toHaveText("Какая дверь верная?");
    await expect(count(page)).toHaveText("0 из 6");
    await measure(page, "/my/quiz/doors ask ru");
  });
});

test("signed out goes to the login with the route as next", async ({ page }) => {
  await page.goto("/my/quiz/doors");
  await expect(page).toHaveURL(/\/login\?next=%2Fmy%2Fquiz%2Fdoors$/);
});

test("a learner under six words is sent to the hub, which says why", async ({ page, baseURL }) => {
  await signInThroughForm(page, baseURL ?? "", UNDER_MIN, `is missing on ${baseURL}: ${SEED_HINT}`);
  await page.goto("/my/quiz/doors");
  await expect(page).toHaveURL(/\/my\/quiz$/);
  const card = page.locator('[data-mode="doors"]');
  await expect(card).toHaveAttribute("data-enabled", "false");
  await expect(card).toContainText("Needs 6 words: save 4 more");
});
