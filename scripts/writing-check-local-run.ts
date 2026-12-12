/**
 * The AI check on writing tasks, measured in the browser (WRITE-010, docs/decisions/0313).
 * LOCAL stack only: it reads the stack's URL and keys and refuses any non-loopback URL.
 *
 *   node scripts/memGuard.mjs tsx scripts/writing-check-local-run.ts
 *
 * Seeds one published course whose lesson has a practice writing task followed by the
 * "Compare your text with an example." self-check, then a ticked writing task. The server runs
 * with WRITING_ANALYSIS_MODE=on and an Anthropic key that is refused, so nothing is analysed or
 * billed: a pressed button makes a real pending row (its run then fails), and every other state is
 * a writing_checks row written here with the service role.
 *
 * For each width (360, 1280), in Edge: the visitor's sign-in line; a signed-in learner's empty
 * card, then typed text with a 150-character word, then pressed (checking); a learner with a done
 * check on the first task (every disclosure open) and an off-task one on the second; a failed one
 * with Try again; the daily cap. Prints, per state, whether the expected text is shown, whether
 * the example is drawn, and scrollWidth/innerWidth. Then `npm run viewport360` on the visitor and
 * the done states. Deletes every row and user it made and prints the counts.
 */
import { spawnSync } from "node:child_process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { chromium, type Browser, type Page } from "@playwright/test";
import { applyLocalStackEnv, killProcessTree, startLocalServer } from "./localServer";

const PORT = 4183;
const NAME_SHIM = { content: "window.__name = function (f) { return f; };" };
const PASSWORD = "write010-local-pass";
const EXAMPLE = "Compare your text with an example.";
const LONG = "x".repeat(150);
const BODY = `Yesterday I go to the sea with my friends. ${LONG} We swim a lot.`;
const at = (q: string) => ({ start: BODY.indexOf(q), end: BODY.indexOf(q) + q.length });

const doc = [
  { id: "p-1", kind: "theory", type: "prose", text: [{ text: "Write a few lines." }] },
  { id: "w-1", kind: "task", type: "writing", prompt: [{ text: "Write about your last holiday." }], sendToTeacher: false },
  {
    id: "s-1",
    kind: "theory",
    type: "self_check",
    prompt: [{ text: EXAMPLE }],
    response: "none",
    modelAnswer: [{ text: "Last summer I went to the sea." }],
  },
  { id: "w-2", kind: "task", type: "writing", prompt: [{ text: "Write about your weekend." }], sendToTeacher: true },
];

const DONE = {
  v: 1,
  taskFit: "on_task",
  summary: "A clear little story about the sea.",
  strengths: [{ quote: "with my friends", span: at("with my friends"), note: "A natural phrase." }, { quote: LONG, span: at(LONG), note: "A very long word." }],
  errors: [
    { quote: "I go", span: at("I go"), correction: "I went", category: "grammar", explanation: "It happened yesterday, so use the past." },
    { quote: "We swim", span: at("We swim"), correction: "We swam", category: "grammar", explanation: "Past again." },
  ],
  mainError: 0,
  expressions: [{ expression: "with my friends", quote: "with my friends", span: at("with my friends") }],
  improved: `Yesterday I went to the seaside with my friends. ${LONG} We swam a lot.`,
  goal: "Use the past simple for things that happened yesterday.",
  level: "B1",
};
const OFF_TASK = { ...DONE, taskFit: "off_task", summary: "This is about the sea, not your weekend.", strengths: [], errors: [], mainError: null, expressions: [], improved: "" };

type Seed = { courseId: string; lessonId: string; versionId: string; path: string };
const must = <T>(r: { data: T; error: { message: string } | null }, what: string): NonNullable<T> => {
  if (r.error || r.data === null || r.data === undefined) throw new Error(`${what}: ${r.error?.message ?? "no data"}`);
  return r.data as NonNullable<T>;
};

async function seed(admin: SupabaseClient): Promise<Seed> {
  const tag = `wck-${Date.now().toString(36)}`;
  const course = must(
    await admin
      .from("courses")
      .insert({ slug: tag, title: "Writing check", level: "B1", status: "published", format: "self_paced", subtitle: "s", cover_image_url: "c" })
      .select("id")
      .single(),
    "course",
  );
  const lesson = must(
    await admin.from("lessons").insert({ course_id: course.id, ordinal: 1, title: "Holidays", slug: "holidays", access_level: "anyone" }).select("id").single(),
    "lesson",
  );
  const version = must(await admin.from("lesson_versions").insert({ lesson_id: lesson.id, document: doc, source: "editor" }).select("id").single(), "version");
  must(
    await admin.from("lessons").update({ published_version_id: version.id, published_item_count: 0 }).eq("id", lesson.id).select("id"),
    "publish",
  );
  return { courseId: course.id, lessonId: lesson.id, versionId: version.id, path: `/courses/${tag}/holidays` };
}

async function addUser(admin: SupabaseClient, users: string[], name: string): Promise<{ id: string; email: string }> {
  const email = `write010-${name}-${Date.now().toString(36)}@verify.test`;
  const created = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  if (created.error || !created.data.user) throw created.error ?? new Error("createUser");
  users.push(created.data.user.id);
  return { id: created.data.user.id, email };
}

async function addCheck(admin: SupabaseClient, s: Seed, uid: string, blockId: string, status: string, result: unknown) {
  must(
    await admin
      .from("writing_checks")
      .insert({ user_id: uid, course_id: s.courseId, lesson_id: s.lessonId, block_id: blockId, lesson_version_id: s.versionId, body: BODY, status, result })
      .select("id"),
    `check ${blockId} ${status}`,
  );
}

async function cleanup(admin: SupabaseClient, s: Seed, users: string[]): Promise<void> {
  for (const uid of users) {
    await admin.from("writing_checks").delete().eq("user_id", uid);
    for (const t of ["lesson_attempts", "lesson_opens"]) await admin.from(t).delete().eq("user_id", uid);
    await admin.auth.admin.deleteUser(uid);
  }
  await admin.from("lessons").update({ published_version_id: null }).eq("id", s.lessonId);
  await admin.from("lesson_versions").delete().eq("lesson_id", s.lessonId);
  await admin.from("lessons").delete().eq("id", s.lessonId);
  await admin.from("courses").delete().eq("id", s.courseId);
  const count = async (t: string, col: string, vals: string[]) =>
    vals.length ? (await admin.from(t).select(col, { count: "exact", head: true }).in(col, vals)).count : 0;
  const usersLeft = (await Promise.all(users.map((u) => admin.auth.admin.getUserById(u)))).filter((r) => r.data.user).length;
  console.log(
    `cleanup: courses ${await count("courses", "id", [s.courseId])}, lessons ${await count("lessons", "id", [s.lessonId])}, ` +
      `lesson_versions ${await count("lesson_versions", "lesson_id", [s.lessonId])}, writing_checks ${await count("writing_checks", "user_id", users)}, users ${usersLeft} left`,
  );
}

async function report(page: Page, label: string, expect: string): Promise<void> {
  await page.waitForTimeout(400);
  const shown = await page.getByText(expect, { exact: false }).first().isVisible().catch(() => false);
  const example = await page.getByText(EXAMPLE).count();
  const w = await page.evaluate(() => `${document.documentElement.scrollWidth}/${innerWidth}`);
  console.log(`  ${label.padEnd(26)} expect "${expect.slice(0, 40)}" ${shown ? "shown" : "MISSING"}; example drawn ${example}; ${w}`);
}

async function signIn(page: Page, origin: string, path: string, email: string) {
  await page.goto(`${origin}/login?next=${encodeURIComponent(path)}`, { waitUntil: "networkidle" });
  await page.fill("#email", email);
  await page.fill("#password", PASSWORD);
  await page.click("button[type=submit]");
  await page.waitForURL((url) => url.pathname === path, { timeout: 30_000 });
  await page.waitForLoadState("networkidle");
}

async function openAll(page: Page) {
  await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
}

async function run(browser: Browser, admin: SupabaseClient, origin: string, s: Seed, width: number, users: string[]) {
  const fresh = async () => {
    const ctx = await browser.newContext({ viewport: { width, height: 900 } });
    await ctx.addInitScript(NAME_SHIM);
    return { ctx, page: await ctx.newPage() };
  };
  console.log(`\nEdge ${width}px:`);

  let { ctx, page } = await fresh();
  await page.goto(origin + s.path, { waitUntil: "networkidle" });
  await report(page, "visitor", "Sign in to check your text");
  await ctx.close();

  const a = await addUser(admin, users, `a${width}`);
  ({ ctx, page } = await fresh());
  await signIn(page, origin, s.path, a.email);
  const button = page.getByRole("button", { name: "Check with AI" }).first();
  await report(page, `empty (disabled ${await button.isDisabled()})`, "Check with AI");
  await page.getByRole("textbox").first().fill(BODY);
  await report(page, `typed (disabled ${await button.isDisabled()})`, "Check with AI");
  await button.click();
  await report(page, "checking", "Reading your text");
  const { data: rows } = await admin.from("writing_checks").select("status, body").eq("user_id", a.id);
  console.log(`  rows for the pressed check: ${(rows ?? []).map((r) => `${r.status} (${r.body.length} chars)`).join(", ")}`);
  await ctx.close();

  const b = await addUser(admin, users, `b${width}`);
  await addCheck(admin, s, b.id, "w-1", "done", DONE);
  await addCheck(admin, s, b.id, "w-2", "done", OFF_TASK);
  ({ ctx, page } = await fresh());
  await signIn(page, origin, s.path, b.email);
  await report(page, "done", "One thing to fix");
  await openAll(page);
  await report(page, "done, disclosures open", "We swam");
  await report(page, "off task (second task)", "This text doesn't answer the task");
  await ctx.close();

  const c = await addUser(admin, users, `c${width}`);
  await addCheck(admin, s, c.id, "w-1", "failed", null);
  ({ ctx, page } = await fresh());
  await signIn(page, origin, s.path, c.email);
  await report(page, "failed", "Try again");
  await ctx.close();

  const d = await addUser(admin, users, `d${width}`);
  for (let i = 0; i < 10; i++) await addCheck(admin, s, d.id, `cap-${i}`, "done", DONE);
  ({ ctx, page } = await fresh());
  await signIn(page, origin, s.path, d.email);
  await page.getByRole("textbox").first().fill(BODY);
  await page.getByRole("button", { name: "Check with AI" }).first().click();
  await report(page, "daily cap", "used today's AI checks");
  await ctx.close();
  return b;
}

async function main(): Promise<void> {
  applyLocalStackEnv("writing-check-local-run");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) throw new Error(`refusing non-local Supabase URL: ${url}`);
  // The switch on, and a key Anthropic refuses: nothing in this run is analysed or billed. Not an
  // empty string, which @next/env may fill from .env.local (an assumption, not tested here).
  process.env.WRITING_ANALYSIS_MODE = "on";
  process.env.ANTHROPIC_API_KEY = "invalid-local-key";
  const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const users: string[] = [];
  let s: Seed | null = null;
  const { origin, proc } = await startLocalServer(PORT, url);
  try {
    s = await seed(admin);
    console.log(`Supabase ${url}; lesson ${s.path}`);
    const browser = await chromium.launch({ channel: "msedge", headless: true });
    let done: { email: string } | null = null;
    for (const width of [360, 1280]) done = await run(browser, admin, origin, s, width, users);
    await browser.close();
    console.log(`\nnpm run viewport360, visitor:`);
    spawnSync("npm", ["run", "viewport360", "--", `--base=${origin}`, '--expect="Sign in to check your text"', s.path], { stdio: "inherit", shell: true });
    console.log(`\nnpm run viewport360, a learner with a done check:`);
    spawnSync("npm", ["run", "viewport360", "--", `--base=${origin}`, `--as=${done!.email}:${PASSWORD}`, '--expect="One thing to fix"', s.path], {
      stdio: "inherit",
      shell: true,
    });
  } finally {
    killProcessTree(proc);
    if (s) await cleanup(admin, s, users);
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
