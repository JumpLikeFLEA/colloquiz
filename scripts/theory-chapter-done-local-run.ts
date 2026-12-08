/**
 * A finished lesson reads as finished (PLAY-024, docs/decisions/0297).
 * LOCAL stack only: it reads the stack's URL and keys and refuses any non-loopback URL.
 *
 *   node scripts/memGuard.mjs tsx scripts/theory-chapter-done-local-run.ts
 *
 * Seeds one published course whose lesson has three chapters: "Before we start" (theory only),
 * "Practice" (one multiple-choice exercise) and "What can you do now?" (theory only). Builds and
 * serves the app (scripts/localServer.ts), runs `npm run viewport360` at 360 and 1280 on the fresh
 * lesson, then in Edge at 360 (the phone sheet) and 1280 (the rail), anonymous, prints the strip's
 * count, each chapter row's state and scrollWidth/innerWidth before and after answering the
 * exercise. Then deletes every row it made and prints the counts.
 */
import { spawnSync } from "node:child_process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { chromium, type Page } from "@playwright/test";
import { PLAYGROUND_EXAMPLES } from "../lib/items/__fixtures__/playgroundExamples";
import { applyLocalStackEnv, killProcessTree, startLocalServer } from "./localServer";

const PORT = 4181;
const NAME_SHIM = { content: "window.__name = function (f) { return f; };" };

const raw = PLAYGROUND_EXAMPLES.find((e) => e.label === "selection — MCQ single")!.raw as Record<string, unknown>;
const heading = (id: string, text: string) => ({ id, kind: "theory", type: "heading", level: 1, text: [{ text }] });
const prose = (id: string, text: string) => ({ id, kind: "theory", type: "prose", text: [{ text }] });
const DOC = [
  heading("ch-1", "Before we start"),
  prose("p-1", "Read this first."),
  heading("ch-2", "Practice"),
  { ...raw, id: "x-1", kind: "practice" },
  heading("ch-3", "What can you do now?"),
  prose("p-3", "You can now say it."),
];

type Seed = { courseId: string; lessonIds: string[]; path: string };
const must = <T>(r: { data: T; error: { message: string } | null }, what: string): NonNullable<T> => {
  if (r.error || r.data === null || r.data === undefined) throw new Error(`${what}: ${r.error?.message ?? "no data"}`);
  return r.data as NonNullable<T>;
};

async function seed(admin: SupabaseClient): Promise<Seed> {
  const tag = `thc-${Date.now().toString(36)}`;
  const course = must(
    await admin
      .from("courses")
      .insert({ slug: tag, title: "Theory chapter check", level: "B1", status: "published", format: "self_paced", subtitle: "s", cover_image_url: "c" })
      .select("id")
      .single(),
    "course",
  );
  const lesson = must(
    await admin
      .from("lessons")
      .insert({ course_id: course.id, ordinal: 1, title: "Chapter lesson", slug: "chapters", access_level: "anyone" })
      .select("id")
      .single(),
    "lesson",
  );
  const version = must(
    await admin.from("lesson_versions").insert({ lesson_id: lesson.id, document: DOC, source: "editor" }).select("id").single(),
    "version",
  );
  must(await admin.from("lessons").update({ published_version_id: version.id }).eq("id", lesson.id).select("id"), "publish");
  // A second lesson, so finishing the first does not finish the course: the lesson's own card shows.
  const second = must(
    await admin
      .from("lessons")
      .insert({ course_id: course.id, ordinal: 2, title: "Second lesson", slug: "second", access_level: "anyone" })
      .select("id")
      .single(),
    "lesson 2",
  );
  const v2 = must(
    await admin.from("lesson_versions").insert({ lesson_id: second.id, document: [prose("q-1", "More.")], source: "editor" }).select("id").single(),
    "version 2",
  );
  must(await admin.from("lessons").update({ published_version_id: v2.id }).eq("id", second.id).select("id"), "publish 2");
  return { courseId: course.id, lessonIds: [lesson.id, second.id], path: `/courses/${tag}/chapters` };
}

async function cleanup(admin: SupabaseClient, s: Seed): Promise<void> {
  await admin.from("lessons").update({ published_version_id: null }).in("id", s.lessonIds);
  await admin.from("lesson_versions").delete().in("lesson_id", s.lessonIds);
  await admin.from("lessons").delete().in("id", s.lessonIds);
  await admin.from("courses").delete().eq("id", s.courseId);
  const left = await Promise.all([
    admin.from("courses").select("id", { count: "exact", head: true }).eq("id", s.courseId),
    admin.from("lessons").select("id", { count: "exact", head: true }).in("id", s.lessonIds),
    admin.from("lesson_versions").select("id", { count: "exact", head: true }).in("lesson_id", s.lessonIds),
  ]);
  console.log(`cleanup: courses ${left[0].count}, lessons ${left[1].count}, lesson_versions ${left[2].count} left`);
}

const widths = (page: Page) => page.evaluate(() => `${document.documentElement.scrollWidth}/${innerWidth}`);

async function report(page: Page, width: number, label: string): Promise<void> {
  const strip = await page.locator('[role="progressbar"] + span').first().textContent();
  if (width < 1280) await page.getByRole("button", { name: "Contents" }).click();
  const rows = await page.locator('nav[aria-label="Lesson contents"] a[href^="#chapter-"]').evaluateAll((as) =>
    as.map((a) => {
      const circle = a.firstElementChild!.className;
      const state = circle.includes("bg-highlight") ? "done" : circle.includes("border-current") ? "current" : "todo";
      return `${a.textContent} [${state}]`;
    }),
  );
  console.log(`  ${label}: strip "${strip}"; rows ${rows.join(" | ")}; ${await widths(page)}`);
  if (width < 1280) await page.keyboard.press("Escape");
}

async function run(origin: string, path: string, width: number): Promise<void> {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  await ctx.addInitScript(NAME_SHIM);
  const page = await ctx.newPage();
  await page.goto(origin + path, { waitUntil: "networkidle" });
  console.log(`\nEdge ${width}px:`);
  await report(page, width, "fresh   ");
  await page.getByRole("radio", { name: "She goes to school every day." }).click();
  await page.getByRole("button", { name: "Check" }).click();
  await page.waitForTimeout(300);
  await report(page, width, "finished");
  const label = await page.getByText("Your score", { exact: true }).count();
  const card = (await page.getByText("Your score", { exact: true }).first().locator("..").textContent()) ?? "";
  console.log(`  "Your score" labels: ${label}; its card reads "${card.replace(/\s+/g, " ").trim()}"`);
  await browser.close();
}

async function main(): Promise<void> {
  applyLocalStackEnv("theory-chapter-done-local-run");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) throw new Error(`refusing non-local Supabase URL: ${url}`);
  const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const s = await seed(admin);
  console.log(`Supabase ${url}; lesson ${s.path}`);
  const { origin, proc } = await startLocalServer(PORT, url);
  try {
    for (const width of ["360", "1280"]) {
      console.log(`\nnpm run viewport360 --width=${width}:`);
      spawnSync("npm", ["run", "viewport360", "--", `--base=${origin}`, `--width=${width}`, '--expect="What can you do now"', s.path], {
        stdio: "inherit",
        shell: true,
      });
    }
    for (const width of [360, 1280]) await run(origin, s.path, width);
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
