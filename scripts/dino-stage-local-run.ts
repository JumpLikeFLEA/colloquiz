/**
 * Measures the landing's courses block (docs/decisions/0277, step 5) on the local stack: builds if
 * needed, serves with `next start`, and in Edge at 360 and 1280, light and dark, EN and RU, prints
 * `scrollWidth/innerWidth`, whether the bubble, the dino and the course card are on the page, and
 * the stage's boxes (bubble inside the stage, card below the stage on a phone). Screenshots go to
 * the directory given as the first argument (default: the OS temp dir). Reads only: phrases must
 * already exist on the local stack (`scripts/seed-local-fixtures.ts`, or `import-lesson.ts --phrases-only`,
 * docs/decisions/0279).
 *
 *   npx tsx scripts/dino-stage-local-run.ts <screenshot dir>
 */
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Browser, type Page } from "@playwright/test";
import { applyLocalStackEnv, killProcessTree, startLocalServer } from "./localServer";

const PORT = 4178;

const MEASURE = `(() => {
  function box(el) {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y + window.scrollY), w: Math.round(r.width), h: Math.round(r.height) };
  }
  const section = document.getElementById("catalogue");
  const stage = section ? section.querySelector("[data-paper-quiet]") : null;
  const bubble = stage ? stage.querySelector("p[lang=en]") : null;
  return {
    doc: document.documentElement.scrollWidth + "/" + window.innerWidth,
    htmlLang: document.documentElement.lang,
    dark: document.documentElement.classList.contains("dark"),
    chips: section ? section.querySelectorAll("ul[aria-label] li").length : 0,
    bubbleText: bubble ? bubble.textContent : null,
    stage: box(stage ? stage.firstElementChild : null),
    bubble: box(bubble),
    dino: box(stage ? stage.querySelector(".dino-button > .dino-body") : null),
    card: box(stage ? stage.querySelector("a[href^='/courses/']") : null),
  };
})()`;

/** The longest phrase the SQL allows (80 characters, with a 52-letter unbroken word), put in the bubble. */
const STRESS = `(() => {
  const stage = document.querySelector("#catalogue [data-paper-quiet] > div");
  const bubble = stage.querySelector("p[lang=en]");
  bubble.textContent = "No way! You bought it? " + "x".repeat(52) + " ok?!";
  const s = stage.getBoundingClientRect(), b = bubble.getBoundingClientRect();
  return { chars: bubble.textContent.length, bubbleTopInStage: Math.round(b.top - s.top), bubbleRightInStage: Math.round(s.right - b.right), doc: document.documentElement.scrollWidth + "/" + window.innerWidth };
})()`;

const bubbleText = (page: Page) => page.locator("#catalogue [data-paper-quiet] p[lang=en]").innerText();

/** Step 6: the rotation, its pauses, the dino button, the chips and the pupil (EN, light, 1280 and 360). */
async function interactions(browser: Browser, origin: string): Promise<void> {
  for (const reducedMotion of ["no-preference", "reduce"] as const) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion });
    await context.addCookies([{ name: "colloquiz_landing_lang", value: "en", url: origin }]);
    const page = await context.newPage();
    await page.goto(`${origin}/`, { waitUntil: "networkidle" });
    await page.mouse.move(5, 5);
    const first = await bubbleText(page);
    await page.waitForTimeout(7600);
    const afterWait = await bubbleText(page);
    const pauseName = await page.locator("#catalogue [data-paper-quiet] button[aria-label]").first().getAttribute("aria-label");
    const live = await page.locator(".dino-stage [aria-live]").getAttribute("aria-live");
    console.log(`motion=${reducedMotion}: first "${first}" -> after 7.6 s "${afterWait}" (${first === afterWait ? "unchanged" : "turned"}); button "${pauseName}"; aria-live ${live}`);
    if (reducedMotion === "reduce") {
      const flash = await page.locator(".dino-stage").getAttribute("data-flash");
      const spikeAnim = await page.locator(".dino-spike").first().evaluate((el) => getComputedStyle(el).animationName);
      await page.getByRole("button", { name: "Next phrase" }).click();
      const spikeAfter = await page.locator(".dino-spike").first().evaluate((el) => getComputedStyle(el).animationName);
      console.log(`  reduce: data-flash before ${flash}; spike animation before "${spikeAnim}", after a press "${spikeAfter}"`);
      await context.close();
      continue;
    }
    // Pause, then move off the block and blur: nothing turns.
    await page.getByRole("button", { name: "Pause the phrases" }).click();
    await page.mouse.move(5, 5);
    await page.evaluate("document.activeElement && document.activeElement.blur()");
    const paused = await bubbleText(page);
    await page.waitForTimeout(7600);
    console.log(`  paused: "${paused}" -> "${await bubbleText(page)}"; button now "${await page.locator("#catalogue [data-paper-quiet] button[aria-label]").first().getAttribute("aria-label")}"`);
    // The dino button and a chip.
    const beforeNext = await bubbleText(page);
    await page.getByRole("button", { name: "Next phrase" }).click();
    const afterNext = await bubbleText(page);
    const flash = await page.locator(".dino-stage").getAttribute("data-flash");
    console.log(`  Next phrase: "${beforeNext}" -> "${afterNext}"; data-flash ${flash}; aria-live ${await page.locator(".dino-stage [aria-live]").getAttribute("aria-live")}`);
    const chip = page.locator("#catalogue ul[aria-label] button").nth(4);
    await chip.click();
    console.log(`  chip 5 "${await chip.innerText()}": aria-pressed ${await chip.getAttribute("aria-pressed")}; bubble "${await bubbleText(page)}"; card ${await page.locator(".dino-card a").getAttribute("href")}`);
    // Hover pauses a playing rotation.
    await page.getByRole("button", { name: "Play the phrases" }).click();
    await page.locator(".dino-button").hover();
    const hovered = await bubbleText(page);
    await page.waitForTimeout(7600);
    console.log(`  hovering while playing: "${hovered}" -> "${await bubbleText(page)}"`);
    // The pupil follows a fine pointer.
    const eye = await page.locator(".dino-eye circle").first().boundingBox();
    if (eye) await page.mouse.move(eye.x + 300, eye.y - 200);
    await page.waitForTimeout(100);
    console.log(`  pupil transform: ${await page.locator(".dino-pupil").evaluate((el) => (el as SVGElement).style.transform)}`);
    await context.close();
  }
  // A phone: the dino and the chips stay inside 360.
  const phone = await browser.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true });
  const page = await phone.newPage();
  await page.goto(`${origin}/`, { waitUntil: "networkidle" });
  const dinoButton = page.getByRole("button", { name: "Next phrase" });
  await dinoButton.scrollIntoViewIfNeeded();
  await dinoButton.tap();
  await page.waitForTimeout(1200);
  console.log(`phone: section opacity ${await page.locator("#catalogue").evaluate((el) => getComputedStyle(el).opacity)}, bubble "${await bubbleText(page)}"`);
  console.log(`phone after a tap: ${await page.evaluate("document.documentElement.scrollWidth + '/' + window.innerWidth")}; pupil "${await page.locator(".dino-pupil").evaluate((el) => (el as SVGElement).style.transform)}"`);
  // A viewport shot: an element shot of the tall section caught the scroll-driven reveal mid-entry.
  await page.screenshot({ path: join(process.argv[2] ?? tmpdir(), "dino-stage-phone-tapped.png") });
  await phone.close();
}

async function main(): Promise<void> {
  applyLocalStackEnv("dino-stage-local-run");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) throw new Error(`refusing: ${url} is not the local stack`);
  const shots = process.argv[2] ?? tmpdir();
  const { origin, proc } = await startLocalServer(PORT, url);
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    for (const lang of ["en", "ru"] as const) {
      for (const scheme of ["light", "dark"] as const) {
        for (const width of [360, 1280]) {
          const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme });
          await context.addCookies([{ name: "colloquiz_landing_lang", value: lang, url: origin }]);
          const page = await context.newPage();
          await page.goto(`${origin}/#catalogue`, { waitUntil: "networkidle" });
          // A string, not a function: tsx names inner arrows with an `__name` helper the page lacks.
          const m = await page.evaluate(MEASURE);
          const file = join(shots, `dino-stage-${lang}-${scheme}-${width}.png`);
          await page.locator("#catalogue").screenshot({ path: file });
          console.log(`${lang} ${scheme} ${width}: ${JSON.stringify(m)}`);
          if (scheme === "light") console.log(`${lang} ${width} stress: ${JSON.stringify(await page.evaluate(STRESS))}`);
          await context.close();
        }
      }
    }
    await interactions(browser, origin);
  } finally {
    await browser.close();
    killProcessTree(proc);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
