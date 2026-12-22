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
 *
 * WRITING_LOCAL_RUN_HEADLINES=1 measures the headlines instead (WRITE-012, check-v3): one lesson
 * with five writing tasks, and per level (A2, Russian; B1, English) a learner with one done check
 * per result (no errors, one error, has errors, partly, off task), each written with an id whose
 * hash picks that result's LONGEST line. At 360px, with the learner's theme set to light and then
 * dark in their profile: per headline, the line drawn, its box (width, height, lines at its
 * line-height) and scrollWidth/innerWidth, and an element screenshot into
 * WRITING_LOCAL_RUN_SHOTS (default out/write-012/headlines). Then `npm run viewport360` on each
 * learner, light.
 */
import { spawnSync } from "node:child_process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { chromium, type Browser, type Page } from "@playwright/test";
import { headlineLines, splitHeadline } from "../lib/alliengll/writingHeadlineCopy";
import { HEADLINE_KINDS, variantOf, writingHeadline, type HeadlineKind } from "../lib/writing/analysis/headline";
import { checkHeadline } from "../lib/writing/analysis/headlineText";
import type { StoredWritingCheck } from "../lib/writing/analysis/schema";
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

async function addCheck(admin: SupabaseClient, s: Seed, uid: string, blockId: string, status: string, result: unknown, body = BODY, id?: string): Promise<string> {
  const rows = must(
    await admin
      .from("writing_checks")
      .insert({ ...(id ? { id } : {}), user_id: uid, course_id: s.courseId, lesson_id: s.lessonId, block_id: blockId, lesson_version_id: s.versionId, body, status, result })
      .select("id"),
    `check ${blockId} ${status}`,
  );
  return (rows as { id: string }[])[0].id;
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
  const offId = await addCheck(admin, s, b.id, "w-2", "done", OFF_TASK);
  ({ ctx, page } = await fresh());
  await signIn(page, origin, s.path, b.email);
  await report(page, "done", "One thing to fix");
  await openAll(page);
  await report(page, "done, disclosures open", "We swam");
  const off = checkHeadline(offId, BODY, OFF_TASK as unknown as StoredWritingCheck);
  await report(page, "off task (second task)", `${off.lead} ${off.rest}`);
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

// WRITE-012: one text per result. The id is picked so its hash lands on the result's longest line.
const H_ONE = "Yesterday I go to the sea with my friends.";
const H_MANY = "Yesterday I go to the sea and we swim a lot.";
const hAt = (body: string, q: string) => ({ start: body.indexOf(q), end: body.indexOf(q) + q.length });
const hErr = (body: string, quote: string, correction: string) => ({ quote, span: hAt(body, quote), correction, category: "grammar", explanation: "Use the past here." });
function headlineCase(kind: HeadlineKind, level: "A2" | "B1"): { body: string; result: Record<string, unknown> } {
  const base = { v: 1, strengths: [], mainError: null, expressions: [], upgrades: [], goal: "Use the past simple for yesterday.", level };
  const summary = "A short summary under the headline, as the model writes it.";
  switch (kind) {
    case "noErrors":
      return { body: "Yesterday I went to the sea.", result: { ...base, taskFit: "on_task", summary, errors: [], improved: "Yesterday I went to the sea." } };
    case "oneError":
      return { body: H_ONE, result: { ...base, taskFit: "on_task", summary, errors: [hErr(H_ONE, "I go", "I went")], mainError: 0, improved: "Yesterday I went to the sea with my friends." } };
    case "hasErrors":
      return {
        body: H_MANY,
        result: { ...base, taskFit: "on_task", summary, errors: [hErr(H_MANY, "I go", "I went"), hErr(H_MANY, "we swim", "we swam")], mainError: 0, improved: "Yesterday I went to the sea and we swam a lot." },
      };
    case "partly":
      return { body: "I stayed at home.", result: { ...base, taskFit: "partly", summary, errors: [], improved: "I stayed at home." } };
    case "offTask":
      return { body: "My cat is grey.", result: { ...base, taskFit: "off_task", summary, errors: [], improved: "" } };
  }
}

async function measureHeadlines(): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const shots = process.env.WRITING_LOCAL_RUN_SHOTS ?? "out/write-012/headlines";
  mkdirSync(shots, { recursive: true });
  const users: string[] = [];
  let s: Seed | null = null;
  const { origin, proc } = await startLocalServer(PORT, url);
  try {
    s = await seed(admin);
    // Five writing tasks in place of the default lesson's two.
    const hdoc = HEADLINE_KINDS.map((k) => ({ id: `h-${k}`, kind: "task", type: "writing", prompt: [{ text: `Task for ${k}.` }], sendToTeacher: false }));
    must(await admin.from("lesson_versions").update({ document: hdoc }).eq("id", s.versionId).select("id"), "headline doc");
    console.log(`Supabase ${url}; lesson ${s.path}`);
    const browser = await chromium.launch({ channel: "msedge", headless: true });
    const learners: { level: string; email: string; expect: string }[] = [];
    for (const level of ["A2", "B1"] as const) {
      const u = await addUser(admin, users, `h${level.toLowerCase()}`);
      const lines = headlineLines(level);
      const expected: { kind: HeadlineKind; line: string }[] = [];
      for (const kind of HEADLINE_KINDS) {
        const longest = lines[kind].reduce((best, line, i) => (line.length > lines[kind][best].length ? i : best), 0);
        let id = randomUUID();
        while (variantOf(id) !== longest) id = randomUUID();
        const c = headlineCase(kind, level);
        const h = writingHeadline(c.body, c.result as unknown as StoredWritingCheck, id);
        if (h.kind !== kind || h.variant !== longest) throw new Error(`case ${kind} chose ${h.kind}/${h.variant}, not ${kind}/${longest}`);
        await addCheck(admin, s, u.id, `h-${kind}`, "done", c.result, c.body, id);
        expected.push({ kind, line: lines[kind][longest] });
      }
      // viewport360 matches innerText, which breaks the h4 between its two block spans: the lead only.
      learners.push({ level, email: u.email, expect: splitHeadline(expected[0].line).lead });
      for (const theme of ["light", "dark"] as const) {
        must(await admin.from("profiles").update({ theme_preference: theme }).eq("id", u.id).select("id"), "theme");
        const ctx = await browser.newContext({ viewport: { width: 360, height: 900 } });
        await ctx.addInitScript(NAME_SHIM);
        const page = await ctx.newPage();
        await signIn(page, origin, s.path, u.email);
        await page.reload({ waitUntil: "networkidle" });
        const dark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
        const w = await page.evaluate(() => `${document.documentElement.scrollWidth}/${innerWidth}`);
        console.log(`\n${level} ${theme} (html.dark ${dark}) at 360px: scrollWidth/innerWidth ${w}`);
        for (const { kind, line } of expected) {
          const card = page.locator(`#writing-card-h-${kind}`);
          const el = card.locator("[data-testid=writing-check-headline] h4, [data-testid=writing-check-off-task] > div > p:first-child").first();
          const text = ((await el.textContent().catch(() => null)) ?? "").trim();
          // Each part on its own: the h4's spans (on task, partly), or the off-task line itself.
          const m = await el.evaluate((e) => {
            const parts = e.tagName === "H4" ? Array.from(e.querySelectorAll(":scope > span")) : [e];
            const r = e.getBoundingClientRect();
            return {
              w: Math.round(r.width),
              h: Math.round(r.height),
              parts: parts.map((p) => {
                const cs = getComputedStyle(p);
                return `${Math.round(p.getBoundingClientRect().height / parseFloat(cs.lineHeight))} lines at ${cs.fontSize}/${cs.fontWeight}`;
              }),
            };
          });
          console.log(
            `  ${kind.padEnd(9)} ${text === line ? "as expected" : `MISMATCH: "${text}"`}; ${line.length} chars; box ${m.w}x${m.h}; ${m.parts.join(" + ")}`,
          );
          await card.locator("[data-testid=writing-check-headline], [data-testid=writing-check-off-task] > div").first().screenshot({ path: `${shots}/${level}-${theme}-${kind}.png` });
        }
        await ctx.close();
      }
      must(await admin.from("profiles").update({ theme_preference: "light" }).eq("id", u.id).select("id"), "theme back");
    }
    await browser.close();
    for (const l of learners) {
      console.log(`\nnpm run viewport360, ${l.level} learner, light:`);
      spawnSync("npm", ["run", "viewport360", "--", `--base=${origin}`, `--as=${l.email}:${PASSWORD}`, `--expect="${l.expect}"`, s.path], { stdio: "inherit", shell: true });
    }
  } finally {
    killProcessTree(proc);
    if (s) await cleanup(admin, s, users);
  }
}

async function main(): Promise<void> {
  applyLocalStackEnv("writing-check-local-run");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) throw new Error(`refusing non-local Supabase URL: ${url}`);
  // The switch on, and a key Anthropic refuses: nothing in this run is analysed or billed. Not an
  // empty string, which @next/env may fill from .env.local (an assumption, not tested here).
  process.env.WRITING_ANALYSIS_MODE = "on";
  process.env.ANTHROPIC_API_KEY = "invalid-local-key";
  if (process.env.WRITING_LOCAL_RUN_HEADLINES === "1") return measureHeadlines();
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
