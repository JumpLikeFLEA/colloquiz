/**
 * docs/decisions/0366: Keep Talking, the speaking game at /my/keep-talking, on both phone engines at
 * 360px with touch, signed in through the real login form as the local-stack fixtures
 * (scripts/seed-local-fixtures.ts): kt-player (a live grant on Small Talk, A2, three English words
 * and one Cyrillic), kt-revoked (its only grant revoked), myl-free (no purchase), myl-start (a
 * grant, no words).
 *
 * The recording tests run in Chromium only, with a fake microphone fed from a WAV this file writes
 * (Chromium's --use-file-for-fake-audio-capture; WebKit has no such switch). The refused microphone
 * is a stubbed getUserMedia, so it runs on both. Nothing here writes to the database; the game
 * itself keeps its list in localStorage, which each test's fresh context starts without.
 */

import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, type Page, type PlaywrightWorkerArgs } from "@playwright/test";
import { PHONE_WIDTH } from "../playwright.config";
import { signInThroughForm } from "../scripts/fixtureSignIn";
import { SEED_HINT } from "../scripts/localServer";

const PLAYER = "kt-player@example.com";
const REVOKED = "kt-revoked@example.com";
const FREE = "myl-free@example.com";
const START = "myl-start@example.com";
const PATH = "/my/keep-talking";
const PREFIX: Record<string, string> = { A2: "a2-", B1: "b1-", "B1+": "b1plus-", B2: "b2-", C1: "c1-" };
/** The longest question of each level (lib/keepTalking/questions.ts, 65 to 73 characters). */
const LONGEST: Record<string, string> = { A2: "a2-36", B1: "b1-40", "B1+": "b1plus-30", B2: "b2-09", C1: "c1-14" };
const TYPE_OF = (id: string) => {
  const n = Number(id.split("-")[1]);
  // Per level: 8 life, 8 story, 9 opinion, 8 choose, 9 imagine, 8 explain (questions.test.ts).
  return n <= 8 ? "life" : n <= 16 ? "story" : n <= 25 ? "opinion" : n <= 33 ? "choose" : n <= 42 ? "imagine" : "explain";
};

/** A 16-bit mono 48 kHz WAV: "quiet" is faint noise, "silence" is zero, "tone" is a voice-like tone. */
function writeWav(name: string, segments: [kind: "quiet" | "silence" | "tone", seconds: number][]): string {
  const rate = 48_000;
  const samples: number[] = [];
  let seed = 1;
  const noise = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
  let t = 0;
  for (const [kind, sec] of segments) {
    for (let i = 0; i < Math.round(sec * rate); i++, t++) {
      const s = t / rate;
      let v = 0;
      if (kind === "quiet") v = noise() * 0.002;
      else if (kind === "tone") {
        const env = 0.6 + 0.4 * Math.sin(2 * Math.PI * 3 * s);
        v = env * (0.25 * Math.sin(2 * Math.PI * 150 * s) + 0.12 * Math.sin(2 * Math.PI * 300 * s) + 0.08 * Math.sin(2 * Math.PI * 450 * s) + 0.05 * Math.sin(2 * Math.PI * 900 * s));
      }
      samples.push(v);
    }
  }
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + samples.length * 2, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((v, i) => buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2));
  const path = join(tmpdir(), `keep-talking-${name}.wav`);
  writeFileSync(path, buf);
  return path;
}

// The spec's file: 1 s quiet, 2 s tone, 1.5 s silence, 2 s tone, 0.4 s silence, 2 s tone; then quiet,
// so the file does not loop back into a tone before Finish.
const VOICE_WAV = writeWav("voice", [["quiet", 1], ["tone", 2], ["silence", 1.5], ["tone", 2], ["silence", 0.4], ["tone", 2], ["quiet", 40]]);
const SILENT_WAV = writeWav("silent", [["quiet", 60]]);
const micArgs = (wav: string) => ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${wav}`];

/**
 * A Chromium of its own with the fake microphone, in the project's phone settings: launch options
 * cannot be set per describe group (Playwright: "it forces a new worker"), and the file's other
 * tests run on both engines without them.
 */
async function withMic(playwright: PlaywrightWorkerArgs["playwright"], baseURL: string | undefined, wav: string, body: (page: Page) => Promise<void>) {
  const browser = await playwright.chromium.launch({ args: micArgs(wav) });
  try {
    const u = test.info().project.use;
    const context = await browser.newContext({
      viewport: u.viewport,
      userAgent: u.userAgent,
      deviceScaleFactor: u.deviceScaleFactor,
      isMobile: u.isMobile,
      hasTouch: u.hasTouch,
      baseURL,
    });
    await body(await context.newPage());
  } finally {
    await browser.close();
  }
}

test.use({ storageState: { cookies: [], origins: [] } });

const signIn = (page: Page, baseURL: string | undefined, email: string) => signInThroughForm(page, baseURL ?? "", email, `is missing on ${baseURL}: ${SEED_HINT}`);

async function setLang(page: Page, baseURL: string | undefined, lang: "en" | "ru") {
  await page.context().addCookies([{ name: "colloquiz_landing_lang", value: lang, url: baseURL ?? "" }]);
}

async function measure(page: Page, label: string) {
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  console.log(`[${test.info().project.name}] ${label}: scrollWidth/innerWidth ${m.sw}/${m.iw}`);
  expect(m.sw, `${label} scrolls sideways`).toBeLessThanOrEqual(PHONE_WIDTH);
}

const phase = (page: Page) => page.locator("[data-kt=player]");
const questionId = (page: Page) => page.locator("[data-kt=question]").getAttribute("data-question-id");

async function openGame(page: Page, baseURL: string | undefined, email = PLAYER, lang: "en" | "ru" = "en") {
  await signIn(page, baseURL, email);
  await setLang(page, baseURL, lang);
  await page.goto(PATH, { waitUntil: "networkidle" });
}

async function spinToThink(page: Page, name: RegExp | string = "Spin a question") {
  await page.getByRole("button", { name }).click();
  await expect(phase(page)).toHaveAttribute("data-kt-phase", "think", { timeout: 2_000 });
}

/** The localStorage key the game uses for this learner (found after the first spin). */
async function storageKey(page: Page): Promise<string> {
  const key = await page.evaluate(() => Object.keys(localStorage).find((k) => k.startsWith("keep-talking:v1:")) ?? null);
  expect(key, "the game saved its list").not.toBeNull();
  return key!;
}

test.describe("access", () => {
  test("signed out goes to the login page with the game as next", async ({ page }) => {
    await page.goto(PATH);
    await expect(page).toHaveURL(/\/login\?next=%2Fmy%2Fkeep-talking$/);
  });

  for (const email of [FREE, REVOKED]) {
    test(`${email}: the locked page and the locked block, no microphone`, async ({ page, baseURL }) => {
      await page.addInitScript(() => {
        (window as unknown as { __mic: number }).__mic = 0;
        const md = navigator.mediaDevices;
        if (md?.getUserMedia) {
          const real = md.getUserMedia.bind(md);
          md.getUserMedia = (c) => {
            (window as unknown as { __mic: number }).__mic += 1;
            return real(c);
          };
        }
      });
      await signIn(page, baseURL, email);
      for (const lang of ["en", "ru"] as const) {
        await setLang(page, baseURL, lang);
        await page.goto(PATH, { waitUntil: "networkidle" });
        const locked = page.locator("[data-kt=locked]");
        await expect(locked).toContainText(lang === "en" ? "Keep Talking opens with any course." : "Keep Talking открывается с покупкой любого курса.");
        // PROG-031: the locked intro names no control the page lacks.
        const intro = page.locator("main h1 + p");
        await expect(intro).toHaveText(lang === "en" ? /^A speaking game: a random question/ : /^Разговорная игра: случайный вопрос/);
        await expect(intro).not.toContainText(lang === "en" ? /Choose your level|spin a question/ : /Выберите уровень/);
        await expect(locked.getByRole("link")).toHaveAttribute("href", "/courses");
        await expect(locked.getByRole("link")).toHaveText(lang === "en" ? "Choose a course" : "Выбрать курс");
        await expect(page.getByRole("button", { name: /Spin a question|Получить вопрос/ })).toHaveCount(0);
        await expect(page.locator(".kt-scene")).toHaveCount(0);
        expect(await page.evaluate(() => (window as unknown as { __mic: number }).__mic)).toBe(0);
        await measure(page, `${PATH} locked ${email} ${lang}`);
        await page.goto("/my", { waitUntil: "networkidle" });
        const block = page.locator('[data-my="keep-talking"]');
        await expect(block).toHaveAttribute("data-keep-talking", "locked");
        await expect(block).not.toContainText(/Coming soon|Скоро/);
      }
    });
  }

  test("kt-player: /my links to the game, A2 is preselected, and a picked level survives a reload", async ({ page, baseURL }) => {
    await signIn(page, baseURL, PLAYER);
    await setLang(page, baseURL, "en");
    await page.goto("/my", { waitUntil: "networkidle" });
    const block = page.locator('[data-my="keep-talking"]');
    await expect(block).toHaveAttribute("data-keep-talking", "open");
    await expect(block).not.toContainText("Coming soon");
    // One focusable link in the block; the record visual is a second link out of the tab order.
    const tabbable = await block.evaluate((el) => [...el.querySelectorAll<HTMLElement>("a, button")].filter((e) => e.tabIndex >= 0).map((e) => e.textContent?.trim()));
    expect(tabbable).toEqual(["Start talking"]);
    await expect(block.locator('[data-my-art="record"]')).toHaveAttribute("aria-hidden", "true");
    const link = block.getByRole("link", { name: "Start talking" });
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await link.click();
    await page.waitForURL(`**${PATH}`);
    await expect(page.locator("[data-kt=levels] [aria-pressed=true]")).toHaveText("A2");
    await page.getByRole("button", { name: "C1", exact: true }).click();
    await expect(page.locator("[data-kt=levels] [aria-pressed=true]")).toHaveText("C1");
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.locator("[data-kt=levels] [aria-pressed=true]")).toHaveText("C1");
  });
});

test.describe("the round, without a microphone", () => {
  test("Spin lands in think within 2 s on the level's question; the countdown ends without recording", async ({ page, baseURL }) => {
    test.setTimeout(60_000);
    await openGame(page, baseURL);
    await expect(page).toHaveTitle("Keep Talking — Floyd");
    await measure(page, `${PATH} start en`);
    await expect(page.locator("[data-kt=question]")).toHaveText("Your question will land here");
    await expect(page.locator("[data-kt=panel]")).toContainText("A random question for your level");
    await page.getByRole("button", { name: "Spin a question" }).click();
    await expect(phase(page)).toHaveAttribute("data-kt-phase", "spin");
    await expect(page.locator("[data-kt=panel]")).toHaveText("Spinning…");
    await expect(page.locator("[data-kt=levels] button").first()).toBeDisabled();
    await expect(phase(page)).toHaveAttribute("data-kt-phase", "think", { timeout: 2_000 });
    expect(await questionId(page)).toMatch(/^a2-\d\d$/);
    await expect(page.locator("[data-kt=countdown]")).toHaveText(/Think for a moment: 1[0-5]/);
    await expect(page.locator("[data-kt=countdown]")).toHaveText("Ready when you are", { timeout: 17_000 });
    await page.waitForTimeout(3_000);
    await expect(phase(page)).toHaveAttribute("data-kt-phase", "think");
    await measure(page, `${PATH} think en`);
  });

  test("PROG-031: a tapped panel button keeps the card's background; no hover on a touch screen", async ({ page, baseURL }) => {
    await openGame(page, baseURL);
    await page.getByRole("button", { name: "Spin a question" }).tap();
    await expect(phase(page)).toHaveAttribute("data-kt-phase", "think", { timeout: 2_000 });
    await page.getByRole("button", { name: "Another question" }).tap();
    await expect(phase(page)).toHaveAttribute("data-kt-phase", "think", { timeout: 2_000 });
    const m = await page.getByRole("button", { name: "Another question" }).evaluate((el) => ({
      bg: getComputedStyle(el).backgroundColor,
      card: getComputedStyle(el.closest("[data-kt=panel]")!).backgroundColor,
      hoverMedia: matchMedia("(hover: hover)").matches,
    }));
    console.log(`[${test.info().project.name}] think after a tap: ${JSON.stringify(m)}`);
    expect(m.hoverMedia).toBe(false);
    expect(m.bg).toBe(m.card);
    await page.locator("[data-kt=panel]").screenshot({ path: test.info().outputPath("think-after-tap.png") });
    await measure(page, `${PATH} think after a tap en`);
  });

  test("Another question gives another id and type; after a reload the next pick is neither", async ({ page, baseURL }) => {
    await openGame(page, baseURL);
    await page.getByRole("button", { name: "B1", exact: true }).click();
    await spinToThink(page);
    const first = (await questionId(page))!;
    await spinToThink(page, "Another question");
    const second = (await questionId(page))!;
    expect(second).not.toBe(first);
    expect(TYPE_OF(second)).not.toBe(TYPE_OF(first));
    await page.reload({ waitUntil: "networkidle" });
    await spinToThink(page);
    const third = (await questionId(page))!;
    expect([first, second]).not.toContain(third);
    expect(TYPE_OF(third)).not.toBe(TYPE_OF(second));
  });

  test("changing the level in think ends the round; pressing the pressed level does not", async ({ page, baseURL }) => {
    await openGame(page, baseURL);
    await spinToThink(page);
    const id = await questionId(page);
    await page.getByRole("button", { name: "A2", exact: true }).click();
    await expect(phase(page)).toHaveAttribute("data-kt-phase", "think");
    expect(await questionId(page)).toBe(id);
    await page.getByRole("button", { name: "B2", exact: true }).click();
    await expect(phase(page)).toHaveAttribute("data-kt-phase", "start");
    await expect(page.locator("[data-kt=question]")).toHaveText("Your question will land here");
    await expect(page.locator("[data-kt=words]")).toHaveCount(0);
    await spinToThink(page);
    expect(await questionId(page)).toMatch(/^b2-/);
  });

  test("the bonus words are the three English phrases, never the Cyrillic one; a learner with none sees none", async ({ page, baseURL }) => {
    await openGame(page, baseURL);
    await spinToThink(page);
    const words = page.locator("[data-kt=words]");
    await expect(words.locator("small")).toHaveText("Bonus words");
    expect((await words.locator("span").allTextContents()).sort()).toEqual(["a shame", "get lost", "on purpose"]);
    await expect(page.locator(".kt-scene")).not.toContainText("привет");
    await page.context().clearCookies();
    await openGame(page, baseURL, START);
    await spinToThink(page);
    await expect(page.locator("[data-kt=words]")).toHaveCount(0);
    await expect(page.locator(".kt-scene")).not.toContainText("Bonus words");
  });

  test("a refused microphone keeps the question and says why", async ({ page, baseURL }) => {
    await page.addInitScript(() => {
      if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("denied", "NotAllowedError"));
    });
    for (const lang of ["en", "ru"] as const) {
      await openGame(page, baseURL, PLAYER, lang);
      await spinToThink(page, lang === "en" ? "Spin a question" : "Получить вопрос");
      const id = await questionId(page);
      // An engine without MediaRecorder (Playwright's WebKit on Windows) gets the existing
      // "Recording doesn't work in this browser" line instead, before any microphone request.
      const recorder = await page.evaluate(() => typeof MediaRecorder !== "undefined" && typeof AudioContext !== "undefined");
      console.log(`[${test.info().project.name}] MediaRecorder and AudioContext: ${recorder}`);
      await page.getByRole("button", { name: lang === "en" ? "Start talking" : "Начать говорить" }).click();
      await expect(page.locator("[data-kt=notice]")).toHaveText(
        recorder
          ? lang === "en"
            ? "We can't hear you. Allow the microphone in your browser and try again."
            : "Мы вас не слышим. Разрешите доступ к микрофону в браузере и попробуйте ещё раз."
          : lang === "en"
            ? "Recording doesn't work in this browser. Open this page in Safari or Chrome."
            : "В этом браузере запись не работает. Откройте страницу в Safari или Chrome.",
      );
      await expect(phase(page)).toHaveAttribute("data-kt-phase", "think");
      expect(await questionId(page)).toBe(id);
      await measure(page, `${PATH} no microphone ${lang}`);
      await page.context().clearCookies();
    }
  });

  test("the longest question of each level stays inside the cloud at 360px and 1280px", async ({ page, baseURL }) => {
    test.setTimeout(120_000);
    await openGame(page, baseURL);
    await spinToThink(page);
    const key = await storageKey(page);
    for (const width of [PHONE_WIDTH, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      for (const [level, id] of Object.entries(LONGEST)) {
        const others = await page.evaluate(
          ([lvl, keep]) => {
            const prefix = { A2: "a2", B1: "b1", "B1+": "b1plus", B2: "b2", C1: "c1" }[lvl as string]!;
            return Array.from({ length: 50 }, (_, i) => `${prefix}-${String(i + 1).padStart(2, "0")}`).filter((x) => x !== keep);
          },
          [level, id],
        );
        await page.evaluate(([k, lvl, used]) => localStorage.setItem(k as string, JSON.stringify({ level: lvl, perLevel: { [lvl as string]: { used, lastId: null, lastType: null } } })), [key, level, others] as const);
        await page.reload({ waitUntil: "networkidle" });
        await expect(page.locator("[data-kt=levels] [aria-pressed=true]")).toHaveText(level);
        await spinToThink(page);
        expect(await questionId(page)).toBe(id);
        const fit = await page.evaluate(() => {
          const q = document.querySelector<HTMLElement>("[data-kt=question]")!;
          const cloud = document.querySelector<SVGElement>(".kt-cloud svg")!.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(q);
          const t = range.getBoundingClientRect();
          return { inside: t.left >= cloud.left && t.right <= cloud.right && t.top >= cloud.top && t.bottom <= cloud.bottom, t: [t.top, t.bottom, t.left, t.right], cloud: [cloud.top, cloud.bottom, cloud.left, cloud.right] };
        });
        console.log(`[${test.info().project.name}] ${id} at ${width}px: text ${fit.t.map(Math.round)} in cloud ${fit.cloud.map(Math.round)}`);
        expect(fit.inside, `${id} at ${width}px`).toBe(true);
        expect(await questionId(page)).toMatch(new RegExp(`^${PREFIX[level]}`));
      }
    }
  });

  test("reduced motion: the spin lands at once and the hills keep still", async ({ page, baseURL }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openGame(page, baseURL);
    await page.evaluate(() => {
      const seen: string[] = [];
      (window as unknown as { __seen: string[] }).__seen = seen;
      const q = document.querySelector("[data-kt=question]")!;
      new MutationObserver(() => seen.push(q.textContent ?? "")).observe(q, { childList: true, characterData: true, subtree: true });
    });
    await page.getByRole("button", { name: "Spin a question" }).click();
    await expect(phase(page)).toHaveAttribute("data-kt-phase", "think");
    const seen = await page.evaluate(() => [...new Set((window as unknown as { __seen: string[] }).__seen)]);
    expect(seen, "no intermediate question").toEqual([await page.locator("[data-kt=question]").textContent()]);
    const hills = () => page.evaluate(() => [...document.querySelectorAll("[data-hill]")].map((h) => h.getAttribute("transform")));
    const before = await hills();
    await page.waitForTimeout(1_000);
    expect(await hills()).toEqual(before);
  });

  test("Russian copy on the start, spin and think states", async ({ page, baseURL }) => {
    await openGame(page, baseURL, PLAYER, "ru");
    await expect(page.getByText("Разговорная игра")).toBeVisible();
    await expect(page.getByText("Выберите уровень, получите случайный вопрос и ответьте на него вслух.", { exact: false })).toBeVisible();
    await expect(page.getByText("Ваш уровень")).toBeVisible();
    await expect(page.getByText("До 90 секунд на ответ")).toBeVisible();
    await expect(page.locator("[data-kt=question]")).toHaveText("Здесь появится ваш вопрос");
    await expect(page.locator("[data-kt=panel]")).toContainText("Случайный вопрос для вашего уровня");
    await expect(page).toHaveTitle("Keep Talking — Floyd");
    await measure(page, `${PATH} start ru`);
    await page.getByRole("button", { name: "Получить вопрос" }).click();
    await expect(page.locator("[data-kt=panel]")).toHaveText("Выбираем вопрос…");
    await expect(phase(page)).toHaveAttribute("data-kt-phase", "think");
    await expect(page.locator("[data-kt=countdown]")).toHaveText(/Время подумать: 1[0-5]/);
    await expect(page.getByRole("button", { name: "Другой вопрос" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Начать говорить" })).toBeVisible();
    await expect(page.locator("[data-kt=words] small")).toHaveText("Бонусные слова");
    await measure(page, `${PATH} think ru`);
  });
});

test.describe("recording (Chromium, fake microphone)", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "WebKit has no fake-microphone file");

  async function record(page: Page, ms: number, finishName: string = "Finish") {
    await expect(phase(page)).toHaveAttribute("data-kt-phase", "rec");
    await page.waitForTimeout(ms);
    await page.getByRole("button", { name: finishName }).click();
    await expect(phase(page)).toHaveAttribute("data-kt-phase", "done");
  }

  test("a take of the spec's file: about 9 s and one long pause; a second and a third take", async ({ playwright, baseURL }) =>
    withMic(playwright, baseURL, VOICE_WAV, async (page) => {
    test.setTimeout(90_000);
    const requests: string[] = [];
    await openGame(page, baseURL);
    const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
    page.on("request", (r) => {
      const u = r.url();
      if (u.startsWith(supabase) || new URL(u).pathname.startsWith("/api/")) requests.push(u);
    });
    await spinToThink(page);
    const id = await questionId(page);
    await page.getByRole("button", { name: "Start talking" }).click();
    await expect(phase(page)).toHaveAttribute("data-kt-phase", "rec");
    await expect(page.locator("[data-kt=levels] button").first()).toBeDisabled();
    await expect(page.getByRole("button", { name: "Finish" })).toBeFocused();
    await measure(page, `${PATH} rec en`);
    await record(page, 9_000);
    const takes = page.locator("[data-kt=take]");
    await expect(page.locator("[data-kt=result] h2")).toHaveText("That was your voice");
    await expect(takes).toHaveCount(1);
    const t1 = await takes.first().evaluate((e) => ({ s: Number((e as HTMLElement).dataset.seconds), p: Number((e as HTMLElement).dataset.pauses), text: e.querySelector("p")!.textContent }));
    console.log(`[${test.info().project.name}] take 1: ${t1.text}`);
    expect(t1.s).toBeGreaterThanOrEqual(8);
    expect(t1.s).toBeLessThanOrEqual(10);
    expect(t1.p).toBe(1);
    await expect(takes.first().locator("p")).toContainText("Take 1");
    await expect(takes.first().locator("p")).toContainText("1 long pause");
    await expect(page.getByRole("button", { name: "Say it again, better" })).toBeFocused();
    await measure(page, `${PATH} done one take en`);

    // Play: the audio plays and the white line moves.
    await page.getByRole("button", { name: "Play take 1" }).click();
    await expect.poll(() => takes.first().locator("audio").evaluate((a) => (a as HTMLAudioElement).paused)).toBe(false);
    await expect(page.getByRole("button", { name: "Pause take 1" })).toBeVisible();
    const x0 = Number(await takes.first().locator("[data-kt=head]").getAttribute("x1"));
    await page.waitForTimeout(1_200);
    const x1 = Number(await takes.first().locator("[data-kt=head]").getAttribute("x1"));
    expect(x1).toBeGreaterThan(x0);
    await page.getByRole("button", { name: "Pause take 1" }).click();

    // A second take: the same question, two rainbows.
    await page.getByRole("button", { name: "Say it again, better" }).click();
    await expect(phase(page)).toHaveAttribute("data-kt-phase", "think");
    expect(await questionId(page)).toBe(id);
    await page.getByRole("button", { name: "Start talking" }).click();
    await record(page, 4_000);
    await expect(page.locator("[data-kt=result] h2")).toHaveText("Two takes, one question");
    await expect(takes).toHaveCount(2);
    await expect(page.locator("[data-kt=rainbow]")).toHaveCount(2);
    await measure(page, `${PATH} done two takes en`);
    const second = await takes.nth(1).locator("audio").getAttribute("src");

    // A third take keeps Take 1 and replaces Take 2.
    await page.getByRole("button", { name: "Say it again, better" }).click();
    await page.getByRole("button", { name: "Start talking" }).click();
    await record(page, 6_000);
    await expect(takes).toHaveCount(2);
    const after = await takes.first().evaluate((e) => ({ s: Number((e as HTMLElement).dataset.seconds), p: Number((e as HTMLElement).dataset.pauses), text: e.querySelector("p")!.textContent }));
    expect(after).toEqual(t1);
    expect(await takes.nth(1).locator("audio").getAttribute("src")).not.toBe(second);
    await expect(takes.nth(1).locator("p")).toContainText("Take 2");
    expect(requests, "no request to Supabase or /api/* from the spin to done").toEqual([]);

    // New question spins and clears the takes.
    await page.getByRole("button", { name: "New question" }).click();
    await expect(phase(page)).toHaveAttribute("data-kt-phase", "think", { timeout: 2_000 });
    await expect(takes).toHaveCount(0);
    }));

  test("the keyboard drives the round, and focus lands on each state's main button", async ({ playwright, baseURL }) =>
    withMic(playwright, baseURL, VOICE_WAV, async (page) => {
    test.setTimeout(60_000);
    await openGame(page, baseURL);
    // Tab reaches every control of the game, in DOM order.
    const names: string[] = [];
    await page.locator("[data-kt=levels] button").first().focus();
    for (let i = 0; i < 6; i++) {
      if (i > 0) await page.keyboard.press("Tab");
      names.push(await page.evaluate(() => document.activeElement?.textContent?.trim() ?? ""));
    }
    expect(names).toEqual(["A2", "B1", "B1+", "B2", "C1", "Spin a question"]);
    await page.keyboard.press("Enter");
    await expect(phase(page)).toHaveAttribute("data-kt-phase", "think", { timeout: 2_000 });
    await expect(page.getByRole("button", { name: "Start talking" })).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(page.getByRole("button", { name: "Another question" })).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(phase(page)).toHaveAttribute("data-kt-phase", "rec");
    await expect(page.getByRole("button", { name: "Finish" })).toBeFocused();
    await page.waitForTimeout(4_000);
    await page.keyboard.press("Enter");
    await expect(phase(page)).toHaveAttribute("data-kt-phase", "done");
    await expect(page.getByRole("button", { name: "Say it again, better" })).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(page.getByRole("button", { name: "Play take 1" })).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(phase(page)).toHaveAttribute("data-kt-phase", "think");
    await expect(page.getByRole("button", { name: "Start talking" })).toBeFocused();
    }));

  test("a hidden tab or a closing page during rec lands in done with the take; a level change then ends the round", async ({ playwright, baseURL }) =>
    withMic(playwright, baseURL, VOICE_WAV, async (page) => {
    test.setTimeout(60_000);
    await openGame(page, baseURL);
    for (const how of ["hidden", "pagehide"] as const) {
      await spinToThink(page, how === "hidden" ? "Spin a question" : "New question");
      await page.getByRole("button", { name: "Start talking" }).click();
      await expect(phase(page)).toHaveAttribute("data-kt-phase", "rec");
      await page.waitForTimeout(3_500);
      await page.evaluate((h) => {
        if (h === "hidden") {
          Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
          document.dispatchEvent(new Event("visibilitychange"));
          Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
        } else {
          window.dispatchEvent(new PageTransitionEvent("pagehide"));
        }
      }, how);
      await expect(phase(page)).toHaveAttribute("data-kt-phase", "done");
      await expect(page.locator("[data-kt=take]")).toHaveCount(1);
    }
    // Pressing the level that is already pressed keeps the round: the question and the take stay.
    const kept = await questionId(page);
    await page.getByRole("button", { name: "A2", exact: true }).click();
    await expect(page.locator("[data-kt=levels] [aria-pressed=true]")).toHaveText("A2");
    await expect(phase(page)).toHaveAttribute("data-kt-phase", "done");
    await expect(page.locator("[data-kt=take]")).toHaveCount(1);
    expect(await questionId(page)).toBe(kept);
    // Changing the level in done ends the round too: the empty cloud, no takes.
    await page.getByRole("button", { name: "B1", exact: true }).click();
    await expect(phase(page)).toHaveAttribute("data-kt-phase", "start");
    await expect(page.locator("[data-kt=take]")).toHaveCount(0);
    await expect(page.locator("[data-kt=question]")).toHaveText("Your question will land here");
    }));

  test("switching EN to RU keeps the question in think and the takes in done; Russian on rec and done", async ({ playwright, baseURL }) =>
    withMic(playwright, baseURL, VOICE_WAV, async (page) => {
    test.setTimeout(60_000);
    await openGame(page, baseURL);
    await spinToThink(page);
    const id = await questionId(page);
    await page.getByRole("button", { name: "RU", exact: true }).click();
    await expect(page.getByRole("button", { name: "Начать говорить" })).toBeVisible();
    expect(await questionId(page)).toBe(id);
    await page.getByRole("button", { name: "Начать говорить" }).click();
    await expect(page.getByRole("button", { name: "Закончить" })).toBeFocused();
    await measure(page, `${PATH} rec ru`);
    await record(page, 9_000, "Закончить");
    await expect(page.locator("[data-kt=result] h2")).toHaveText("Так звучал ваш голос");
    const take = page.locator("[data-kt=take]").first();
    await expect(take.locator("p")).toContainText("Попытка 1");
    await expect(take.locator("p")).toContainText(/\d+ секунд[аы]?/);
    await expect(take.locator("p")).toContainText("1 долгая пауза");
    await expect(page.getByRole("button", { name: "Слушать попытку 1" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Сказать ещё раз, лучше" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Новый вопрос" })).toBeVisible();
    await measure(page, `${PATH} done one take ru`);
    const facts = await take.locator("p").textContent();
    await page.getByRole("button", { name: "EN", exact: true }).click();
    await expect(page.locator("[data-kt=result] h2")).toHaveText("That was your voice");
    await expect(page.locator("[data-kt=take]")).toHaveCount(1);
    expect(await page.locator("[data-kt=take] p").first().textContent()).not.toBe(facts);
    await page.getByRole("button", { name: "RU", exact: true }).click();
    await page.getByRole("button", { name: "Сказать ещё раз, лучше" }).click();
    await page.getByRole("button", { name: "Начать говорить" }).click();
    await record(page, 4_000, "Закончить");
    await expect(page.locator("[data-kt=result] h2")).toHaveText("Две попытки, один вопрос");
    await expect(page.getByRole("button", { name: "Слушать попытку 2" })).toBeVisible();
    await measure(page, `${PATH} done two takes ru`);
    await page.getByRole("button", { name: "Слушать попытку 2" }).click();
    await expect(page.getByRole("button", { name: "Остановить попытку 2" })).toBeVisible();
    }));

  test("PROG-031: Finish after a tap looks enabled; a refused play says so, in EN and RU", async ({ playwright, baseURL }) =>
    withMic(playwright, baseURL, VOICE_WAV, async (page) => {
    test.setTimeout(60_000);
    await openGame(page, baseURL);
    await page.getByRole("button", { name: "Spin a question" }).tap();
    await expect(phase(page)).toHaveAttribute("data-kt-phase", "think", { timeout: 2_000 });
    await page.getByRole("button", { name: "Start talking" }).tap();
    await expect(phase(page)).toHaveAttribute("data-kt-phase", "rec");
    const finish = page.getByRole("button", { name: "Finish" });
    await expect(finish).toBeEnabled();
    const m = await finish.evaluate((el) => ({
      bg: getComputedStyle(el).backgroundColor,
      card: getComputedStyle(el.closest("[data-kt=panel]")!).backgroundColor,
      opacity: getComputedStyle(el).opacity,
    }));
    console.log(`[${test.info().project.name}] rec after a tap: ${JSON.stringify(m)}`);
    expect(m.bg).toBe(m.card);
    expect(m.opacity).toBe("1");
    await page.locator("[data-kt=panel]").screenshot({ path: test.info().outputPath("rec-after-tap.png") });
    await page.waitForTimeout(3_000);
    await finish.tap();
    await expect(phase(page)).toHaveAttribute("data-kt-phase", "done");

    // Positive control first: an unstubbed play plays and shows no line.
    const take = page.locator("[data-kt=take]").first();
    await page.getByRole("button", { name: "Play take 1" }).click();
    await expect.poll(() => take.locator("audio").evaluate((a) => (a as HTMLAudioElement).paused)).toBe(false);
    await page.getByRole("button", { name: "Pause take 1" }).click();
    await expect(take.locator("[data-kt=play-failed]")).toHaveCount(0);

    // The browser refuses: play() rejects as an unsupported format does.
    await page.evaluate(() => {
      HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException("refused", "NotSupportedError"));
    });
    await page.getByRole("button", { name: "Play take 1" }).click();
    await expect(take.locator("[data-kt=play-failed]")).toHaveText("Your browser couldn't play this take.");
    await expect(page.getByRole("button", { name: "Play take 1" })).toBeVisible();
    await measure(page, `${PATH} done play refused en`);
    await page.getByRole("button", { name: "RU", exact: true }).click();
    await expect(take.locator("[data-kt=play-failed]")).toHaveText("Браузер не смог воспроизвести эту попытку.");
    await measure(page, `${PATH} done play refused ru`);
    await page.locator("[data-kt=result]").screenshot({ path: test.info().outputPath("play-refused-ru.png") });
    }));

  test("reduced motion: the trail still follows the voice during rec", async ({ playwright, baseURL }) =>
    withMic(playwright, baseURL, VOICE_WAV, async (page) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openGame(page, baseURL);
    await spinToThink(page);
    const trail = () => page.evaluate(() => document.querySelector(".kt-ribbon path")?.getAttribute("d") ?? "");
    const still = await trail();
    await page.waitForTimeout(500);
    expect(await trail()).toBe(still);
    await page.getByRole("button", { name: "Start talking" }).click();
    await expect(phase(page)).toHaveAttribute("data-kt-phase", "rec");
    await page.waitForTimeout(1_500);
    const a = await trail();
    await page.waitForTimeout(500);
    const b = await trail();
    expect(a).not.toBe(still);
    expect(b).not.toBe(a);
    }));
});

test.describe("only silence (Chromium, fake microphone)", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "WebKit has no fake-microphone file");

  test("a silent take keeps no take and the same question", async ({ playwright, baseURL }) =>
    withMic(playwright, baseURL, SILENT_WAV, async (page) => {
    for (const lang of ["en", "ru"] as const) {
      await openGame(page, baseURL, PLAYER, lang);
      await spinToThink(page, lang === "en" ? "Spin a question" : "Получить вопрос");
      const id = await questionId(page);
      await page.getByRole("button", { name: lang === "en" ? "Start talking" : "Начать говорить" }).click();
      await expect(phase(page)).toHaveAttribute("data-kt-phase", "rec");
      await page.waitForTimeout(3_000);
      await page.getByRole("button", { name: lang === "en" ? "Finish" : "Закончить" }).click();
      await expect(page.locator("[data-kt=notice]")).toHaveText(
        lang === "en" ? "We didn't catch any sound. Check your microphone and try again." : "Звука не было. Проверьте микрофон и попробуйте ещё раз.",
      );
      await expect(phase(page)).toHaveAttribute("data-kt-phase", "think");
      await expect(page.locator("[data-kt=take]")).toHaveCount(0);
      expect(await questionId(page)).toBe(id);
      await page.context().clearCookies();
    }
    }));
});
