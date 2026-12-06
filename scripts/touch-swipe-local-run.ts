/**
 * Phone: a swipe that starts on a drag chip must scroll the page (PLAY-023, docs/decisions/0292).
 * LOCAL stack only: it reads the stack's URL and keys and refuses any non-loopback URL.
 *
 *   npx tsx scripts/touch-swipe-local-run.ts
 *
 * Seeds one published course whose lesson has a drag-gaps, an ordering and a matching exercise
 * with prose between them (so the page scrolls), builds and serves the app (scripts/localServer.ts),
 * then in Chromium (Pixel 7) at 360 with CDP touch, on each of: a placed drag-gaps word, a bank
 * chip, an ordering handle and a matching bank chip, prints
 *   - SWIPE: a 60px swipe up in 6 steps of 16 ms, no hold: the sensor that captured the press,
 *     scrollY before and after, and whether the card's content changed;
 *   - HOLD: a 300 ms hold, then a move onto a target: captured, scrollY, whether the card changed.
 * Also a quick tap on a placed word (it still removes it), and a mouse drag past 5px in Edge at 1280.
 * Then deletes every row it made and prints the counts. WebKit has no touch-move API (e2e/touchDrag.ts).
 */
import { spawnSync } from "node:child_process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { chromium, devices, type Locator, type Page } from "@playwright/test";
import { applyLocalStackEnv, killProcessTree, startLocalServer } from "./localServer";
import { readCaptures, watchCaptures } from "../e2e/touchDrag";

const PORT = 4178;
const NAME_SHIM = { content: "window.__name = function (f) { return f; };" };

const filler = (id: string) => ({
  id,
  kind: "theory",
  type: "prose",
  text: [{ text: "Filler paragraph so the page can scroll. ".repeat(40) }],
});

const GAPS = {
  id: "gaps-1",
  kind: "practice",
  type: "slots",
  payload: {
    prompt: "Complete.\nA: I ___ you. B: You ___ me. A: We ___ it. B: They ___ it. A: I ___ it. B: We ___ it.",
    input: "drag",
    gaps: ["a", "b", "c", "d", "e", "f"].map((g, i) => ({
      id: g,
      acceptedAnswers: [["see", "like", "know", "want", "need", "love"][i]],
      explanationRef: "why",
    })),
    explanations: { why: "Because." },
  },
};
const WORDS = ["see", "like", "know", "want", "need", "love"];
const ORDERING = {
  id: "order-1",
  kind: "practice",
  type: "ordering",
  payload: {
    prompt: "Put the words in the correct order.",
    elements: [
      { id: "w1", text: "she", explanationRef: "e" },
      { id: "w2", text: "always", explanationRef: "e" },
      { id: "w3", text: "arrives", explanationRef: "e" },
      { id: "w4", text: "early", explanationRef: "e" },
    ],
    explanations: { e: "Order." },
  },
};
const MATCHING = {
  id: "match-1",
  kind: "practice",
  type: "matching",
  payload: {
    prompt: "Match each word to its definition.",
    left: [
      { id: "l1", content: { kind: "text", text: "ubiquitous" } },
      { id: "l2", content: { kind: "text", text: "meticulous" } },
    ],
    right: [
      { id: "r1", content: { kind: "text", text: "present everywhere" } },
      { id: "r2", content: { kind: "text", text: "very careful" } },
    ],
    pairs: [
      { id: "p1", left: "l1", right: "r1", explanationRef: "e" },
      { id: "p2", left: "l2", right: "r2", explanationRef: "e" },
    ],
    explanations: { e: "Meaning." },
  },
};

type Seed = { courseId: string; lessonId: string; path: string };
const must = <T>(r: { data: T; error: { message: string } | null }, what: string): NonNullable<T> => {
  if (r.error || r.data === null || r.data === undefined) throw new Error(`${what}: ${r.error?.message ?? "no data"}`);
  return r.data as NonNullable<T>;
};

async function seed(admin: SupabaseClient): Promise<Seed> {
  const tag = `tsw-${Date.now().toString(36)}`;
  const course = must(
    await admin
      .from("courses")
      .insert({ slug: tag, title: "Touch swipe check", level: "B1", status: "published", format: "self_paced", subtitle: "s", cover_image_url: "c" })
      .select("id")
      .single(),
    "course",
  );
  const lesson = must(
    await admin
      .from("lessons")
      .insert({ course_id: course.id, ordinal: 1, title: "Swipe lesson", slug: "swipe", access_level: "anyone" })
      .select("id")
      .single(),
    "lesson",
  );
  const document = [filler("f1"), GAPS, filler("f2"), ORDERING, filler("f3"), MATCHING, filler("f4")];
  const version = must(
    await admin.from("lesson_versions").insert({ lesson_id: lesson.id, document, source: "editor" }).select("id").single(),
    "version",
  );
  must(await admin.from("lessons").update({ published_version_id: version.id }).eq("id", lesson.id).select("id"), "publish");
  return { courseId: course.id, lessonId: lesson.id, path: `/courses/${tag}/swipe` };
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

const center = async (l: Locator) => {
  const b = (await l.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
/** The card's content as the learner reads it: text, plus each button's aria-label (gaps, order). */
const content = (page: Page, id: string) =>
  page.evaluate((sel) => {
    const root = document.querySelector(sel)!;
    const labels = Array.from(root.querySelectorAll("button")).map((b) => b.getAttribute("aria-label") ?? b.textContent?.trim());
    return `${(root as HTMLElement).innerText.replace(/\s+/g, " ")} || ${labels.join(" | ")}`;
  }, `#exercise-${id}`);

type Target = { name: string; card: string; el: () => Locator; dest: () => Locator };

function targets(page: Page): Target[] {
  const gaps = () => page.locator("#exercise-gaps-1");
  const order = () => page.locator("#exercise-order-1");
  const match = () => page.locator("#exercise-match-1");
  return [
    {
      name: "placed drag-gaps word",
      card: "gaps-1",
      el: () => gaps().getByRole("button", { name: /^"need" in gap 5\./ }),
      dest: () => gaps().getByRole("button", { name: "Gap 6, empty", exact: true }),
    },
    {
      name: "drag-gaps bank chip",
      card: "gaps-1",
      el: () => gaps().getByRole("button", { name: "love", exact: true }),
      dest: () => gaps().getByRole("button", { name: "Gap 6, empty", exact: true }),
    },
    {
      name: "ordering handle",
      card: "order-1",
      el: () => order().getByRole("button", { name: /^Drag to reorder "/ }).first(),
      dest: () => order().getByRole("button", { name: /^Drag to reorder "/ }).nth(2),
    },
    {
      name: "matching bank chip",
      card: "match-1",
      el: () => match().getByRole("button", { name: "present everywhere", exact: true }),
      dest: () => match().getByRole("button", { name: "Empty answer slot — tap to select" }).first(),
    },
  ];
}

async function fillFiveGaps(page: Page) {
  const g = page.locator("#exercise-gaps-1");
  for (let i = 1; i <= 5; i++) {
    await g.getByRole("button", { name: `Gap ${i}, empty`, exact: true }).tap();
    await g.getByRole("button", { name: WORDS[i - 1], exact: true }).tap();
  }
}

async function phone(origin: string, path: string): Promise<void> {
  const device = devices["Pixel 7"];
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...device, viewport: { ...device.viewport, width: 360 } });
  await ctx.addInitScript(NAME_SHIM);
  const page = await ctx.newPage();
  await page.goto(origin + path, { waitUntil: "networkidle" });
  console.log("\nChromium (Pixel 7) at 360, touch:");
  await page.locator("#exercise-gaps-1").scrollIntoViewIfNeeded();
  await fillFiveGaps(page);

  const cdp = await ctx.newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", x?: number, y?: number) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: x!, y: y!, id: 1 }] });
  const toMiddle = (l: Locator) => l.evaluate((n) => n.scrollIntoView({ block: "center" }));

  const fresh = async () => {
    await page.goto(origin + path, { waitUntil: "networkidle" });
    await page.locator("#exercise-gaps-1").scrollIntoViewIfNeeded();
    await fillFiveGaps(page);
  };
  for (const t of targets(page)) {
    // SWIPE, no hold.
    await fresh();
    await toMiddle(t.el());
    await page.waitForTimeout(150);
    await watchCaptures(page);
    let before = await content(page, t.card);
    let p = await center(t.el());
    let y0 = await page.evaluate(() => scrollY);
    await touch("touchStart", p.x, p.y);
    for (let i = 1; i <= 6; i++) {
      await touch("touchMove", p.x, p.y - i * 10);
      await page.waitForTimeout(16);
    }
    await touch("touchEnd");
    await page.waitForTimeout(300);
    let after = await content(page, t.card);
    console.log(
      `  SWIPE ${t.name}: captured [${(await readCaptures(page)).join("; ") || "none"}]; scrollY ${y0} -> ${await page.evaluate(() => scrollY)}; card ${before === after ? "unchanged" : "CHANGED"}`,
    );
    if (before !== after) console.log(`    before: ${before}\n    after:  ${after}`);

    // HOLD 300 ms, then move onto the destination.
    await fresh();
    await toMiddle(t.el());
    await page.waitForTimeout(150);
    await watchCaptures(page);
    before = await content(page, t.card);
    p = await center(t.el());
    const d = await center(t.dest());
    y0 = await page.evaluate(() => scrollY);
    await touch("touchStart", p.x, p.y);
    await page.waitForTimeout(300);
    for (let i = 1; i <= 10; i++) {
      await touch("touchMove", p.x + ((d.x - p.x) * i) / 10, p.y + ((d.y - p.y) * i) / 10);
      await page.waitForTimeout(16);
    }
    await touch("touchEnd");
    await page.waitForTimeout(300);
    after = await content(page, t.card);
    console.log(
      `  HOLD  ${t.name}: captured [${(await readCaptures(page)).join("; ") || "none"}]; scrollY ${y0} -> ${await page.evaluate(() => scrollY)}; card ${before === after ? "unchanged" : "CHANGED"}`,
    );
  }

  // A quick tap on a placed word still removes it (0288).
  await fresh();
  const g = page.locator("#exercise-gaps-1");
  await toMiddle(g);
  const word = g.getByRole("button", { name: /^"[a-z]+" in gap \d\./ }).first();
  const label = await word.getAttribute("aria-label");
  const bankBefore = await g.getByRole("button", { name: /^(see|like|know|want|need|love)$/ }).count();
  await word.tap();
  await page.waitForTimeout(200);
  const bankAfter = await g.getByRole("button", { name: /^(see|like|know|want|need|love)$/ }).count();
  console.log(`  TAP placed word [${label}]: bank chips ${bankBefore} -> ${bankAfter}`);
  await cdp.detach();
  await browser.close();
}

async function mouse(origin: string, path: string): Promise<void> {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  await page.goto(origin + path, { waitUntil: "networkidle" });
  const g = page.locator("#exercise-gaps-1");
  await g.scrollIntoViewIfNeeded();
  const chip = g.getByRole("button", { name: "love", exact: true });
  const dest = g.getByRole("button", { name: "Gap 1, empty", exact: true });
  const a = await center(chip);
  const b = await center(dest);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x + 3, a.y, { steps: 2 });
  await page.mouse.move(b.x, b.y, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  const placed = await g.getByRole("button", { name: /^"love" in gap \d\./ }).count();
  if (placed !== 1) console.log(`  debug: ${(await content(page, "gaps-1")).slice(0, 600)}`);
  console.log(`\nEdge mouse at 1280: drag "love" past 5px toward gap 1 -> placed in a gap: ${placed === 1 ? "yes" : "NO"}`);
  await browser.close();
}

async function main(): Promise<void> {
  applyLocalStackEnv("touch-swipe-local-run");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) throw new Error(`refusing non-local Supabase URL: ${url}`);
  const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const s = await seed(admin);
  console.log(`Supabase ${url}; lesson ${s.path}`);
  const { origin, proc } = await startLocalServer(PORT, url);
  try {
    for (const width of ["360", "1280"]) {
      console.log(`
npm run viewport360 --width=${width}:`);
      spawnSync("npm", ["run", "viewport360", "--", `--base=${origin}`, `--width=${width}`, '--expect="Put the words"', '--expect="Match each word"', s.path], {
        stdio: "inherit",
        shell: true,
      });
    }
    await phone(origin, s.path);
    await mouse(origin, s.path);
  } finally {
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
