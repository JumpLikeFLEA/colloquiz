/**
 * Sort into groups: a placed statement gets a violet frame (PLAY-026).
 * LOCAL stack only: it reads the stack's URL and keys and refuses any non-loopback URL.
 *
 *   node scripts/memGuard.mjs tsx scripts/sort-placed-local-run.ts
 *
 * Seeds one published course whose lesson has the notes doc's sort exercise ("Who or what was
 * it: Zoe, the DJ or the dog?"), builds and serves the app (scripts/localServer.ts), runs
 * `npm run viewport360` at 360 and 1280, then in Edge at 360 and 1280, light and dark, prints the
 * computed border, fill and box-shadow (the ring) of a statement in each state: pool, selected
 * (in the pool), placed, placed + selected, and after Check (right, wrong), with
 * scrollWidth/innerWidth. Then deletes every row it made and prints the counts.
 */
import { spawnSync } from "node:child_process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { chromium, type Locator, type Page } from "@playwright/test";
import { applyLocalStackEnv, killProcessTree, startLocalServer } from "./localServer";

const PORT = 4179;
const NAME_SHIM = { content: "window.__name = function (f) { return f; };" };

const t = (text: string) => ({ kind: "text", text });
const S = {
  zoe: "She played the guitar at the party.",
  dj: "He played music until midnight.",
  dog: "It ate the birthday cake.",
  zoe2: "She sang a song for her friend.",
};
const SORT = {
  id: "sort-1",
  kind: "practice",
  type: "matching",
  payload: {
    presentation: "sort",
    prompt: "Who or what was it: Zoe, the DJ or the dog?",
    left: [
      { id: "s1", content: t(S.zoe) },
      { id: "s2", content: t(S.dj) },
      { id: "s3", content: t(S.dog) },
      { id: "s4", content: t(S.zoe2) },
    ],
    right: [
      { id: "zoe", content: t("Zoe") },
      { id: "dj", content: t("The DJ") },
      { id: "dog", content: t("The dog") },
    ],
    pairs: [
      { id: "p1", left: "s1", right: "zoe", explanationRef: "e" },
      { id: "p2", left: "s2", right: "dj", explanationRef: "e" },
      { id: "p3", left: "s3", right: "dog", explanationRef: "e" },
      { id: "p4", left: "s4", right: "zoe", explanationRef: "e" },
    ],
    explanations: { e: "Read the story again." },
  },
};

type Seed = { courseId: string; lessonId: string; path: string };
const must = <T>(r: { data: T; error: { message: string } | null }, what: string): NonNullable<T> => {
  if (r.error || r.data === null || r.data === undefined) throw new Error(`${what}: ${r.error?.message ?? "no data"}`);
  return r.data as NonNullable<T>;
};

async function seed(admin: SupabaseClient): Promise<Seed> {
  const tag = `srt-${Date.now().toString(36)}`;
  const course = must(
    await admin
      .from("courses")
      .insert({ slug: tag, title: "Sort placed check", level: "B1", status: "published", format: "self_paced", subtitle: "s", cover_image_url: "c" })
      .select("id")
      .single(),
    "course",
  );
  const lesson = must(
    await admin
      .from("lessons")
      .insert({ course_id: course.id, ordinal: 1, title: "Sort lesson", slug: "sort", access_level: "anyone" })
      .select("id")
      .single(),
    "lesson",
  );
  const version = must(
    await admin.from("lesson_versions").insert({ lesson_id: lesson.id, document: [SORT], source: "editor" }).select("id").single(),
    "version",
  );
  must(await admin.from("lessons").update({ published_version_id: version.id }).eq("id", lesson.id).select("id"), "publish");
  return { courseId: course.id, lessonId: lesson.id, path: `/courses/${tag}/sort` };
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

const chip = (page: Page, text: string): Locator =>
  page.locator("#exercise-sort-1 button").filter({ hasText: text }).first();
const bucket = (page: Page, name: string): Locator =>
  page.locator("#exercise-sort-1 button").filter({ hasText: new RegExp(`^${name}`) }).first();

async function style(l: Locator): Promise<string> {
  // The chip has transition-colors (150 ms): let it settle before reading.
  await l.page().waitForTimeout(400);
  return l.evaluate((n) => {
    const c = getComputedStyle(n);
    return `border ${c.borderTopWidth} ${c.borderTopColor}; fill ${c.backgroundColor}; ring ${c.boxShadow === "none" ? "none" : c.boxShadow}`;
  });
}
const widths = (page: Page) => page.evaluate(() => `${document.documentElement.scrollWidth}/${innerWidth}`);

async function run(origin: string, path: string, width: number, scheme: "light" | "dark"): Promise<void> {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme });
  await ctx.addInitScript(NAME_SHIM);
  const page = await ctx.newPage();
  await page.goto(origin + path, { waitUntil: "networkidle" });
  await page.locator("#exercise-sort-1").scrollIntoViewIfNeeded();
  const dark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
  console.log(`\nEdge ${width}px ${scheme} (html.dark ${dark}):`);
  console.log(`  pool:              ${await style(chip(page, S.zoe))}  [${await widths(page)}]`);
  await chip(page, S.zoe).click();
  console.log(`  selected (pool):   ${await style(chip(page, S.zoe))}  [${await widths(page)}]`);
  await bucket(page, "Zoe").click();
  console.log(`  placed:            ${await style(chip(page, S.zoe))}  [${await widths(page)}]`);
  console.log(`  pool beside it:    ${await style(chip(page, S.dj))}`);
  await chip(page, S.zoe).click();
  console.log(`  placed + selected: ${await style(chip(page, S.zoe))}  [${await widths(page)}]`);
  await bucket(page, "Zoe").click(); // re-place in the same bucket
  // Place the rest: DJ right, dog wrong (into Zoe), zoe2 right.
  for (const [s, b] of [
    [S.dj, "The DJ"],
    [S.dog, "Zoe"],
    [S.zoe2, "Zoe"],
  ] as const) {
    await chip(page, s).click();
    await bucket(page, b).click();
  }
  console.log(`  all placed:        ${await style(chip(page, S.dog))}  [${await widths(page)}]`);
  await page.locator("#exercise-sort-1").getByRole("button", { name: "Check" }).click();
  await page.waitForTimeout(200);
  console.log(`  checked, right:    ${await style(chip(page, S.zoe))}  [${await widths(page)}]`);
  console.log(`  checked, wrong:    ${await style(chip(page, S.dog))}`);
  await browser.close();
}

async function main(): Promise<void> {
  applyLocalStackEnv("sort-placed-local-run");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) throw new Error(`refusing non-local Supabase URL: ${url}`);
  const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const s = await seed(admin);
  console.log(`Supabase ${url}; lesson ${s.path}`);
  const { origin, proc } = await startLocalServer(PORT, url);
  try {
    for (const width of ["360", "1280"]) {
      console.log(`\nnpm run viewport360 --width=${width}:`);
      spawnSync("npm", ["run", "viewport360", "--", `--base=${origin}`, `--width=${width}`, '--expect="Who or what was it"', s.path], {
        stdio: "inherit",
        shell: true,
      });
    }
    for (const width of [360, 1280]) for (const scheme of ["light", "dark"] as const) await run(origin, s.path, width, scheme);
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
