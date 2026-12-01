/**
 * Measures the landing's courses block (docs/decisions/0277, step 5) on the local stack: builds if
 * needed, serves with `next start`, and in Edge at 360 and 1280, light and dark, EN and RU, prints
 * `scrollWidth/innerWidth`, whether the bubble, the dino and the course card are on the page, and
 * the stage's boxes (bubble inside the stage, card below the stage on a phone). Screenshots go to
 * the directory given as the first argument (default: the OS temp dir). Reads only: phrases must
 * already exist on the local stack (Studio, or `set_course_phrases`).
 *
 *   npx tsx scripts/dino-stage-local-run.ts <screenshot dir>
 */
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";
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
    chips: section ? section.querySelectorAll("ul[aria-label] a").length : 0,
    bubbleText: bubble ? bubble.textContent : null,
    stage: box(stage ? stage.firstElementChild : null),
    bubble: box(bubble),
    dino: box(stage ? stage.querySelector("svg") : null),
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
  } finally {
    await browser.close();
    killProcessTree(proc);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
