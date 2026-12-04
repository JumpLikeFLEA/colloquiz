/**
 * Drag gaps: one tap removes a placed word, "Clear all" (docs/decisions/0288). LOCAL stack only:
 * it reads the stack's URL and keys (`supabase status`) and refuses any non-loopback URL.
 *
 *   npx tsx scripts/drag-gaps-remove-local-run.ts
 *
 * It seeds one published self-paced course whose lesson has the owner's six-gap exercise ("Max and
 * Kate argue", authored/courses/can-men-and-women-be-friends.json, block gaps-1) and a two-gap
 * control, builds and serves the app (scripts/localServer.ts), then prints:
 *   - Edge at 360 and 1280: `scrollWidth/innerWidth`, the card's height and the action row in each
 *     state (nothing placed, some placed, all placed, after a one-tap removal, after Clear all,
 *     after Check), and Clear all's contrast from its computed colours;
 *   - Edge mouse: a drag to another gap, a drag that ends back on its own gap;
 *   - Edge keyboard: Space and Enter on a placed word (does a click leak?), Delete, Clear all's focus;
 *   - WebKit (iPhone 13) and Chromium (Pixel 7) at 360 with touch: a quick tap on a placed word;
 *     in Chromium also a long-press past the TouchSensor's 200 ms that ends on its own gap, and a
 *     short swipe that starts on a placed word (WebKit has no touch-move API, e2e/touchDrag.ts).
 * Then it deletes every row it made and prints the counts.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { chromium, devices, webkit, type Browser, type Page } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { applyLocalStackEnv, killProcessTree, startLocalServer } from "./localServer";
import { readCaptures, watchCaptures } from "../e2e/touchDrag";

const PORT = 4177;
/** tsx (esbuild keepNames) wraps named functions in `__name(...)`, which the page doesn't have. */
const NAME_SHIM = { content: "window.__name = function (f) { return f; };" };
const GAPS1 = "#exercise-gaps-1";

const OWNER_EXERCISE = {
  id: "gaps-1",
  kind: "practice",
  type: "slots",
  payload: {
    prompt:
      "Max and Kate argue. Complete the dialogue.\nMax: Okay, I'm with Harry. A man can't be friends with a woman he finds ___.\nKate: So you're ___ you don't find me attractive?\nMax: That's not what I ___!\nKate: Then what do you ___?\nMax: I mean... we're ___ friends. It's different.\nKate: Sure. We ___ much live together on weekends.",
    input: "drag",
    gaps: [
      { id: "g1", acceptedAnswers: ["attractive"], explanationRef: "why" },
      { id: "g2", acceptedAnswers: ["saying"], explanationRef: "why" },
      { id: "g3", acceptedAnswers: ["said"], explanationRef: "why" },
      { id: "g4", acceptedAnswers: ["mean"], explanationRef: "why" },
      { id: "g5", acceptedAnswers: ["just"], explanationRef: "why" },
      { id: "g6", acceptedAnswers: ["pretty"], explanationRef: "why" },
    ],
    explanations: { why: "See the dialogue." },
  },
};
const CONTROL_EXERCISE = {
  id: "gaps-2",
  kind: "practice",
  type: "slots",
  payload: {
    prompt: "I ___ home and she ___ to work.",
    input: "drag",
    gaps: [
      { id: "c1", acceptedAnswers: ["walk"], explanationRef: "why" },
      { id: "c2", acceptedAnswers: ["drives"], explanationRef: "why" },
    ],
    explanations: { why: "Present simple." },
  },
};
const WORDS = ["attractive", "saying", "said", "mean", "just", "pretty"];

type Seed = { courseId: string; lessonId: string; path: string };

const must = <T>(r: { data: T; error: { message: string } | null }, what: string): NonNullable<T> => {
  if (r.error || r.data === null || r.data === undefined) throw new Error(`${what}: ${r.error?.message ?? "no data"}`);
  return r.data as NonNullable<T>;
};

async function seed(admin: SupabaseClient): Promise<Seed> {
  const tag = `dgr-${Date.now().toString(36)}`;
  const course = must(
    await admin
      .from("courses")
      .insert({ slug: tag, title: "Drag gaps check", level: "B1", status: "published", format: "self_paced", subtitle: "s", cover_image_url: "c" })
      .select("id")
      .single(),
    "course",
  );
  const lesson = must(
    await admin
      .from("lessons")
      .insert({ course_id: course.id, ordinal: 1, title: "Gaps lesson", slug: "gaps", access_level: "anyone" })
      .select("id")
      .single(),
    "lesson",
  );
  const document = [
    { id: "p1", kind: "theory", type: "prose", text: [{ text: "Drag the words." }] },
    OWNER_EXERCISE,
    CONTROL_EXERCISE,
  ];
  const version = must(
    await admin.from("lesson_versions").insert({ lesson_id: lesson.id, document, source: "editor" }).select("id").single(),
    "version",
  );
  must(await admin.from("lessons").update({ published_version_id: version.id }).eq("id", lesson.id).select("id"), "publish");
  return { courseId: course.id, lessonId: lesson.id, path: `/courses/${tag}/gaps` };
}

async function cleanup(admin: SupabaseClient, s: Seed): Promise<void> {
  await admin.from("lessons").update({ published_version_id: null }).eq("id", s.lessonId);
  await admin.from("lesson_versions").delete().eq("lesson_id", s.lessonId);
  await admin.from("lessons").delete().eq("id", s.lessonId);
  await admin.from("courses").delete().eq("id", s.courseId);
  const left = await Promise.all([
    admin.from("courses").select("id", { count: "exact", head: true }).eq("id", s.courseId),
    admin.from("lessons").select("id", { count: "exact", head: true }).eq("id", s.lessonId),
    admin.from("lesson_versions").select("id", { count: "exact", head: true }).eq("lesson_id", s.lessonId),
  ]);
  console.log(`cleanup: courses ${left[0].count}, lessons ${left[1].count}, lesson_versions ${left[2].count} left`);
}

// ── Page helpers ───────────────────────────────────────────────────────
const card = (page: Page) => page.locator(GAPS1);
const placed = (page: Page, word: string, gap: number) =>
  card(page).getByRole("button", { name: `"${word}" in gap ${gap}. Tap to remove, or drag to move`, exact: true });
const bankWord = (page: Page, word: string) => card(page).getByRole("button", { name: word, exact: true });
const emptyGap = (page: Page, gap: number) => card(page).getByRole("button", { name: `Gap ${gap}, empty`, exact: true });

/** Each gap's content ("" when empty), the bank's words, the selected gap and the focused element. */
async function snapshot(page: Page): Promise<string> {
  return page.evaluate((sel) => {
    const root = document.querySelector(sel)!;
    const buttons = Array.from(root.querySelectorAll("button"));
    const gaps: string[] = [];
    let selected = "-";
    for (const b of buttons) {
      const label = b.getAttribute("aria-label") ?? "";
      let m = /^"(.+)" in gap (\d)\./.exec(label);
      if (m) gaps[Number(m[2]) - 1] = m[1];
      m = /^Gap (\d), empty$/.exec(label);
      if (m) {
        gaps[Number(m[1]) - 1] = "_";
        if (b.getAttribute("aria-pressed") === "true") selected = `gap ${m[1]}`;
      }
    }
    const bank = buttons
      .filter((b) => !b.hasAttribute("aria-label") && b.closest(".min-h-14"))
      .map((b) => b.textContent ?? "");
    const a = document.activeElement as HTMLElement | null;
    const focus =
      !a || a === document.body ? "body" : (a.getAttribute("aria-label") ?? a.textContent?.trim() ?? a.tagName);
    return `gaps [${gaps.join(", ")}] | bank [${bank.join(", ")}] | selected ${selected} | focus ${focus}`;
  }, GAPS1);
}

async function layout(page: Page): Promise<string> {
  return page.evaluate((sel) => {
    const root = document.querySelector(sel)!;
    const card = root.getBoundingClientRect();
    const find = (name: string) =>
      Array.from(root.querySelectorAll("button")).find((b) => b.textContent?.trim() === name);
    const check = find("Check")?.getBoundingClientRect();
    const clear = find("Clear all");
    const c = clear?.getBoundingClientRect();
    const row = check && c
      ? `Check x ${check.left.toFixed(0)}-${check.right.toFixed(0)} h ${check.height.toFixed(0)}, Clear all x ${c.left.toFixed(0)}-${c.right.toFixed(0)} h ${c.height.toFixed(0)} ${(clear as HTMLButtonElement).disabled ? "disabled" : "enabled"}`
      : `Check ${check ? "shown" : "absent"}, Clear all ${clear ? "shown" : "absent"}`;
    return `scrollWidth/innerWidth ${document.documentElement.scrollWidth}/${innerWidth} | card h ${card.height.toFixed(0)} | ${row}`;
  }, GAPS1);
}

async function state(page: Page, label: string): Promise<void> {
  console.log(`  ${label}: ${await layout(page)}\n    ${await snapshot(page)}`);
}

async function placeAllByTap(page: Page): Promise<void> {
  for (let g = 1; g <= 6; g++) {
    await emptyGap(page, g).click();
    await bankWord(page, WORDS[g - 1]).click();
  }
}

/** WCAG contrast of Clear all's text and border on its background, from computed colours. */
async function contrast(page: Page): Promise<string> {
  const c = await page.evaluate((sel) => {
    const b = Array.from(document.querySelector(sel)!.querySelectorAll("button")).find(
      (x) => x.textContent?.trim() === "Clear all",
    )!;
    const s = getComputedStyle(b);
    // Resolve any colour syntax to rgb through a canvas.
    const ctx = document.createElement("canvas").getContext("2d")!;
    const rgb = (v: string) => {
      ctx.fillStyle = "#000";
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, 1, 1);
      return Array.from(ctx.getImageData(0, 0, 1, 1).data.slice(0, 3));
    };
    return { text: rgb(s.color), border: rgb(s.borderTopColor), bg: rgb(s.backgroundColor), raw: [s.color, s.borderTopColor, s.backgroundColor, s.borderTopWidth] };
  }, GAPS1);
  const lum = ([r, g, b]: number[]) => {
    const f = (v: number) => {
      const x = v / 255;
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a: number[], b: number[]) => {
    const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
    return ((l1 + 0.05) / (l2 + 0.05)).toFixed(2);
  };
  return `text rgb(${c.text}) ${ratio(c.text, c.bg)}:1, border ${c.raw[3]} rgb(${c.border}) ${ratio(c.border, c.bg)}:1, on rgb(${c.bg}) (computed: ${c.raw.slice(0, 3).join(" / ")})`;
}

async function open(browser: Browser, origin: string, path: string, width: number, scheme: "light" | "dark" = "light"): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme });
  await ctx.addInitScript(NAME_SHIM);
  const page = await ctx.newPage();
  await page.goto(origin + path, { waitUntil: "networkidle" });
  await card(page).scrollIntoViewIfNeeded();
  await emptyGap(page, 1).waitFor();
  return page;
}

async function center(page: Page, loc: ReturnType<typeof placed>): Promise<{ x: number; y: number }> {
  const box = (await loc.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function edge(browser: Browser, origin: string, path: string): Promise<void> {
  for (const width of [360, 1280]) {
    console.log(`\nEdge ${width}px, mouse, states:`);
    const page = await open(browser, origin, path, width);
    await state(page, "nothing placed");
    for (let g = 1; g <= 3; g++) {
      await emptyGap(page, g).click();
      await bankWord(page, WORDS[g - 1]).click();
    }
    await state(page, "some placed (3 of 6)");
    for (let g = 4; g <= 6; g++) {
      await emptyGap(page, g).click();
      await bankWord(page, WORDS[g - 1]).click();
    }
    await state(page, "all placed");
    await placed(page, "said", 3).click();
    await state(page, "after one tap on \"said\" (gap 3)");
    await bankWord(page, "said").click();
    await state(page, "after tapping \"said\" in the bank");
    await card(page).getByRole("button", { name: "Clear all" }).click();
    await state(page, "after Clear all");
    await placeAllByTap(page);
    await card(page).getByRole("button", { name: "Check" }).click();
    await state(page, "after Check");
    await page.context().close();
  }

  for (const scheme of ["light", "dark"] as const) {
    const page = await open(browser, origin, path, 360, scheme);
    await emptyGap(page, 1).click();
    await bankWord(page, WORDS[0]).click();
    console.log(`\nEdge 360 ${scheme}, Clear all contrast: ${await contrast(page)}`);
    await page.context().close();
  }

  console.log("\nEdge 1280, mouse drags:");
  {
    const page = await open(browser, origin, path, 1280);
    await placeAllByTap(page);
    await state(page, "start");
    const from = await center(page, placed(page, "attractive", 1));
    const to = await center(page, placed(page, "saying", 2));
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 15 });
    await page.mouse.up();
    await page.waitForTimeout(200);
    await state(page, "after dragging \"attractive\" from gap 1 onto gap 2");
    const own = await center(page, placed(page, "said", 3));
    await page.mouse.move(own.x, own.y);
    await page.mouse.down();
    await page.mouse.move(own.x + 40, own.y + 30, { steps: 8 });
    await page.mouse.move(own.x, own.y, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(200);
    await state(page, "after dragging \"said\" away and back onto gap 3");
    await page.context().close();
  }

  console.log("\nEdge 1280, keyboard:");
  {
    const page = await open(browser, origin, path, 1280);
    await placeAllByTap(page);
    const ariaPressed = () => placed(page, "attractive", 1).getAttribute("aria-pressed");
    await placed(page, "attractive", 1).focus();
    await page.keyboard.down("Space");
    await page.waitForTimeout(100);
    const duringDown = await ariaPressed().catch(() => "chip gone");
    await page.keyboard.up("Space");
    await page.waitForTimeout(150);
    console.log(`  Space keydown: chip aria-pressed (dnd-kit's "dragging") ${duringDown}`);
    await state(page, "after Space keyup");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(150);
    await state(page, "after Escape (cancel the keyboard drag)");
    await placed(page, "attractive", 1).focus();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(150);
    await state(page, "after Enter");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(150);
    await state(page, "after Escape");
    await placed(page, "mean", 4).focus();
    await page.keyboard.press("Delete");
    await state(page, "after Delete on \"mean\" (gap 4)");
    await page.keyboard.press("Enter"); // Enter on the focused empty gap: toggles its selection off
    await bankWord(page, "mean").focus();
    await page.keyboard.press("Tab");
    await card(page).getByRole("button", { name: "Clear all" }).focus();
    await page.keyboard.press("Enter");
    await state(page, "after Enter on Clear all");
    await page.context().close();
  }
}

async function phone(engine: "webkit" | "chromium", origin: string, path: string): Promise<void> {
  const device = engine === "webkit" ? devices["iPhone 13"] : devices["Pixel 7"];
  const browser = engine === "webkit" ? await webkit.launch() : await chromium.launch();
  const ctx = await browser.newContext({ ...device, viewport: { ...device.viewport, width: 360 } });
  await ctx.addInitScript(NAME_SHIM);
  const page = await ctx.newPage();
  await page.goto(origin + path, { waitUntil: "networkidle" });
  await card(page).scrollIntoViewIfNeeded();
  await emptyGap(page, 1).waitFor();
  const name = engine === "webkit" ? "WebKit (iPhone 13)" : "Chromium (Pixel 7)";
  console.log(`\n${name} at 360, touch:`);
  for (let g = 1; g <= 6; g++) {
    await emptyGap(page, g).tap();
    await bankWord(page, WORDS[g - 1]).tap();
  }
  await state(page, "all placed by taps");
  await watchCaptures(page);
  await page.touchscreen.tap(...Object.values(await center(page, placed(page, "said", 3))) as [number, number]);
  await page.waitForTimeout(150);
  console.log(`  captured: ${(await readCaptures(page)).join("; ") || "none"}`);
  await state(page, "after a quick tap on \"said\" (gap 3)");
  await bankWord(page, "said").tap();

  if (engine === "chromium") {
    const cdp = await ctx.newCDPSession(page);
    const touch = async (type: "touchStart" | "touchMove" | "touchEnd", x?: number, y?: number) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: x!, y: y!, id: 1 }] });

    await watchCaptures(page);
    let p = await center(page, placed(page, "mean", 4));
    let y0 = await page.evaluate(() => scrollY);
    await touch("touchStart", p.x, p.y);
    await page.waitForTimeout(350);
    for (let i = 1; i <= 5; i++) {
      await touch("touchMove", p.x + i * 6, p.y);
      await page.waitForTimeout(16);
    }
    for (let i = 4; i >= 0; i--) {
      await touch("touchMove", p.x + i * 6, p.y);
      await page.waitForTimeout(16);
    }
    await touch("touchEnd");
    await page.waitForTimeout(200);
    console.log(`  long-press 350 ms on "mean", 30px out and back, released on its own gap; captured: ${(await readCaptures(page)).join("; ") || "none"}; scrollY ${y0} -> ${await page.evaluate(() => scrollY)}`);
    await state(page, "after the long-press");

    await watchCaptures(page);
    p = await center(page, placed(page, "just", 5));
    y0 = await page.evaluate(() => scrollY);
    await touch("touchStart", p.x, p.y);
    for (let i = 1; i <= 6; i++) {
      await touch("touchMove", p.x, p.y - i * 10);
      await page.waitForTimeout(16);
    }
    await touch("touchEnd");
    await page.waitForTimeout(200);
    console.log(`  swipe up 60px in 6 steps of 16 ms, starting on "just", no hold; captured: ${(await readCaptures(page)).join("; ") || "none"}; scrollY ${y0} -> ${await page.evaluate(() => scrollY)}`);
    await state(page, "after the swipe");
    await cdp.detach();
  } else {
    console.log("  long-press and swipe: not drivable in WebKit (Playwright has no touch-move or hold API; new Touch() is an illegal constructor, e2e/touchDrag.ts)");
  }
  await browser.close();
}

async function main(): Promise<void> {
  applyLocalStackEnv("drag-gaps-remove-local-run");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) throw new Error(`refusing non-local Supabase URL: ${url}`);
  const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const s = await seed(admin);
  console.log(`Supabase ${url}; lesson ${s.path}`);
  const { origin, proc } = await startLocalServer(PORT, url);
  const edgeBrowser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    for (const width of ["360", "1280"]) {
      console.log(`
npm run viewport360 --width=${width}:`);
      spawnSync("npm", ["run", "viewport360", "--", `--base=${origin}`, `--width=${width}`, '--expect="Clear all"', '--expect="Max and Kate argue"', s.path], {
        stdio: "inherit",
        shell: true,
      });
    }
    await edge(edgeBrowser, origin, s.path);
    await phone("webkit", origin, s.path);
    await phone("chromium", origin, s.path);
  } finally {
    await edgeBrowser.close();
    killProcessTree(proc);
    await cleanup(admin, s);
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
