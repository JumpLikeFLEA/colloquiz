/**
 * Two REAL AI checks on writing tasks, through the app (check-v2, docs/decisions/0313 Decisions
 * 16-19). LOCAL stack only: it reads the stack's URL and keys and refuses any non-loopback URL.
 * It sends two short made-up texts to Anthropic with the key in .env.local, and so costs money
 * (one structured call each); run it only when asked.
 *
 *   node scripts/memGuard.mjs npx tsx scripts/writing-check-real-run.ts
 *
 * WRITING_REAL_RUN_LEVELS=A2 (comma-separated) runs only those cases: one call each.
 *
 * Seeds one A2 and one B1 course, each with a lesson holding a writing task and a voice task whose
 * "Try to use" lines are the lesson's expressions. For each, in Edge at 360px: signs in a scratch
 * learner, types the text, presses "Check with AI", waits for the result, opens every disclosure,
 * prints the headings shown and scrollWidth/innerWidth, and saves a full-page screenshot to the
 * path given by WRITING_REAL_RUN_SHOTS (default: none). Then prints each stored result, its prompt
 * version and model, and the usage rows written. Deletes the courses, checks and learners; the
 * usage rows stay, as the ledger keeps every spend.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { chromium, type Browser } from "@playwright/test";
import { applyLocalStackEnv, killProcessTree, startLocalServer } from "./localServer";

const PORT = 4184;
const NAME_SHIM = { content: "window.__name = function (f) { return f; };" };
const PASSWORD = "write-real-local-pass";
const SHOTS = process.env.WRITING_REAL_RUN_SHOTS ?? "";
const LEVELS = (process.env.WRITING_REAL_RUN_LEVELS ?? "").split(",").map((x) => x.trim()).filter(Boolean);

type Case = { level: "A2" | "B1"; task: string; expressions: string[]; text: string };
const CASES: Case[] = [
  {
    level: "A2",
    task: "Write 3-5 sentences about your last weekend.",
    expressions: ["I went to", "It was fun"],
    text:
      "Last weekend I go to the park with my sister. We was very happy. The wether was nice and we eat ice cream. " +
      "I live in a big hose near the park. i like weekends",
  },
  {
    level: "B1",
    task: "Write about a busy day at work or school.",
    expressions: ["I was exhausted", "to be honest", "run out of time"],
    text:
      "Yesterday was a very busy day. I had many meetings and I was very tired in the evening. " +
      "My boss said me to finish the report, but I didn't have enough time. To be honest, I like my job. " +
      "I want to go to bed early tonight becuase I am very tired.",
  },
];

const must = <T>(r: { data: T; error: { message: string } | null }, what: string): NonNullable<T> => {
  if (r.error || r.data === null || r.data === undefined) throw new Error(`${what}: ${r.error?.message ?? "no data"}`);
  return r.data as NonNullable<T>;
};

type Seeded = { courseId: string; lessonId: string; path: string };

async function seed(admin: SupabaseClient, c: Case): Promise<Seeded> {
  const tag = `wreal-${c.level.toLowerCase()}-${Date.now().toString(36)}`;
  const course = must(
    await admin
      .from("courses")
      .insert({ slug: tag, title: `Writing ${c.level}`, level: c.level, status: "published", format: "self_paced", subtitle: "s", cover_image_url: "c" })
      .select("id")
      .single(),
    "course",
  );
  const lesson = must(
    await admin.from("lessons").insert({ course_id: course.id, ordinal: 1, title: "My days", slug: "days", access_level: "anyone" }).select("id").single(),
    "lesson",
  );
  const doc = [
    { id: "w-1", kind: "task", type: "writing", prompt: [{ text: c.task }], sendToTeacher: false },
    { id: "v-1", kind: "task", type: "voice", prompt: [{ text: "Say it aloud." }], maxSeconds: 90, listenFor: c.expressions },
  ];
  const version = must(await admin.from("lesson_versions").insert({ lesson_id: lesson.id, document: doc, source: "editor" }).select("id").single(), "version");
  must(await admin.from("lessons").update({ published_version_id: version.id, published_item_count: 0 }).eq("id", lesson.id).select("id"), "publish");
  return { courseId: course.id, lessonId: lesson.id, path: `/courses/${tag}/days` };
}

async function runCase(browser: Browser, admin: SupabaseClient, origin: string, c: Case, s: Seeded, users: string[]) {
  const email = `write-real-${c.level.toLowerCase()}-${Date.now().toString(36)}@verify.test`;
  const created = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  if (created.error || !created.data.user) throw created.error ?? new Error("createUser");
  users.push(created.data.user.id);

  const ctx = await browser.newContext({ viewport: { width: 360, height: 900 } });
  await ctx.addInitScript(NAME_SHIM);
  const page = await ctx.newPage();
  await page.goto(`${origin}/login?next=${encodeURIComponent(s.path)}`, { waitUntil: "networkidle" });
  await page.fill("#email", email);
  await page.fill("#password", PASSWORD);
  await page.click("button[type=submit]");
  await page.waitForURL((u) => u.pathname === s.path, { timeout: 30_000 });
  await page.waitForLoadState("networkidle");
  await page.getByRole("textbox").first().fill(c.text);
  const t0 = Date.now();
  await page.getByRole("button", { name: "Check with AI" }).click();
  await page
    .locator("[data-testid=writing-check-headline], [data-testid=writing-check-off-task]")
    .or(page.getByText("We couldn't"))
    .first()
    .waitFor({ timeout: 180_000 });
  const seconds = ((Date.now() - t0) / 1000).toFixed(1);
  await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
  await page.waitForTimeout(300);
  const box = page.getByTestId("writing-check-view");
  const headings = await box.locator("h4, [aria-label]").evaluateAll((els) =>
    els.map((e) => (e.tagName === "H4" ? e.textContent : `[${e.getAttribute("aria-label")}]`)).filter(Boolean),
  );
  const w = await page.evaluate(() => `${document.documentElement.scrollWidth}/${innerWidth}`);
  console.log(`\n${c.level}: result after ${seconds} s at 360px; scrollWidth/innerWidth ${w}`);
  console.log(`  box: ${headings.join(" | ")}`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/writing-check-${c.level}.png`, fullPage: true });
  await ctx.close();

  const { data } = await admin.from("writing_checks").select("status, prompt_version, model, result, failure").eq("user_id", created.data.user.id);
  for (const r of data ?? []) {
    console.log(`  stored: ${r.status}, ${r.prompt_version}, ${r.model}${r.failure ? `, failure ${r.failure}` : ""}`);
    console.log(JSON.stringify(r.result, null, 2));
  }
}

async function main(): Promise<void> {
  applyLocalStackEnv("writing-check-real-run");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) throw new Error(`refusing non-local Supabase URL: ${url}`);
  process.env.WRITING_ANALYSIS_MODE = "on";
  const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const started = new Date().toISOString();
  const users: string[] = [];
  const seeded: Seeded[] = [];
  const { origin, proc } = await startLocalServer(PORT, url);
  try {
    const browser = await chromium.launch({ channel: "msedge", headless: true });
    for (const c of CASES.filter((x) => LEVELS.length === 0 || LEVELS.includes(x.level))) {
      const s = await seed(admin, c);
      seeded.push(s);
      await runCase(browser, admin, origin, c, s, users);
    }
    await browser.close();
    const { data: usage } = await admin
      .from("provider_usage_events")
      .select("feature, model, input_tokens, output_tokens, cache_write_tokens, cache_read_tokens, outcome")
      .gte("occurred_at", started)
      .eq("feature", "writing_analysis");
    console.log(`\nusage rows since ${started}:`);
    for (const u of usage ?? []) console.log(`  ${JSON.stringify(u)}`);
  } finally {
    killProcessTree(proc);
    for (const uid of users) {
      await admin.from("writing_checks").delete().eq("user_id", uid);
      for (const t of ["lesson_attempts", "lesson_opens"]) await admin.from(t).delete().eq("user_id", uid);
      await admin.auth.admin.deleteUser(uid);
    }
    for (const s of seeded) {
      await admin.from("lessons").update({ published_version_id: null }).eq("id", s.lessonId);
      await admin.from("lesson_versions").delete().eq("lesson_id", s.lessonId);
      await admin.from("lessons").delete().eq("id", s.lessonId);
      await admin.from("courses").delete().eq("id", s.courseId);
    }
    const left = async (t: string, col: string, vals: string[]) =>
      vals.length ? (await admin.from(t).select(col, { count: "exact", head: true }).in(col, vals)).count : 0;
    const usersLeft = (await Promise.all(users.map((u) => admin.auth.admin.getUserById(u)))).filter((r) => r.data.user).length;
    console.log(
      `cleanup: courses ${await left("courses", "id", seeded.map((s) => s.courseId))}, ` +
        `writing_checks ${await left("writing_checks", "user_id", users)}, users ${usersLeft} left`,
    );
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
