/**
 * REAL AI checks on writing tasks, through the app, with the prompt version the app is built with
 * (CHECK_INSTRUCTION_VERSION; docs/decisions/0313). LOCAL stack only: it reads the stack's URL and
 * keys and refuses any non-loopback URL. It sends short made-up texts to Anthropic with the key in
 * .env.local, and so costs money (one structured call per case); run it only when asked.
 *
 *   node scripts/memGuard.mjs npx tsx scripts/writing-check-real-run.ts
 *
 * Eleven named cases: the nine task-fit cases of WRITE-012 (good, many-errors, missing-part,
 * too-short, too-short-2, wrong-topic, same-theme, wrong-topic-a2, random), each with the task_fit expected,
 * and check-v2's two first texts (v2-a2, v2-b1). Filters, both comma-separated, applied together:
 * WRITING_REAL_RUN_NAMES=good,random runs only those cases (a name listed twice runs twice); WRITING_REAL_RUN_LEVELS=A2 only that
 * level. WRITING_REAL_RUN_OUT=<file> writes every outcome as JSON (to compare two prompt versions);
 * WRITING_REAL_RUN_VERBOSE=1 also prints each stored result whole.
 *
 * Seeds one course per case, with a lesson holding a writing task and a voice task whose "Try to
 * use" lines are the lesson's expressions. For each, in Edge at 360px: signs in a scratch learner,
 * types the text, presses "Check with AI", waits for the result, opens every disclosure, prints
 * the headings shown and scrollWidth/innerWidth, and saves a full-page screenshot to the path
 * given by WRITING_REAL_RUN_SHOTS (default: none). Then prints the expected and stored task_fit,
 * the headline drawn, the summary, the strengths and the goal, and the usage rows written. Deletes
 * the courses, checks and learners; the usage rows stay, as the ledger keeps every spend.
 */
import { writeFileSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { chromium, type Browser } from "@playwright/test";
import { applyLocalStackEnv, killProcessTree, startLocalServer } from "./localServer";
import { changedWords } from "../lib/voice/analysis/changedWords";
import { correctedText, hasSilentFix, matchKey, writingHeadline } from "../lib/writing/analysis/headline";
import type { StoredWritingCheck } from "../lib/writing/analysis/schema";

const PORT = 4184;
const NAME_SHIM = { content: "window.__name = function (f) { return f; };" };
const PASSWORD = "write-real-local-pass";
const SHOTS = process.env.WRITING_REAL_RUN_SHOTS ?? "";
const LEVELS = (process.env.WRITING_REAL_RUN_LEVELS ?? "").split(",").map((x) => x.trim()).filter(Boolean);

const NAMES = (process.env.WRITING_REAL_RUN_NAMES ?? "").split(",").map((x) => x.trim()).filter(Boolean);
const OUT = process.env.WRITING_REAL_RUN_OUT ?? "";

type TaskFit = "on_task" | "partly" | "off_task";
type Case = { name: string; level: "A2" | "B1"; task: string; expressions: string[]; text: string; expected: TaskFit };

// The lesson expressions each task's voice block lists ("Try to use"); the check reads them.
const WEEKEND = { task: "Write 3-5 sentences about your last weekend.", expressions: ["I went to", "It was fun"] };
const BUSY_DAY = { task: "Write about a busy day at work or school.", expressions: ["I was exhausted", "to be honest", "run out of time"] };
const FILM = {
  task: "Write about a film you saw. Say what it is about and why you liked or didn't like it.",
  expressions: ["It's about", "I liked it because"],
};
const HOLIDAY = { task: "Write about your last holiday.", expressions: ["I went to", "It was fun"] };

/** WRITE-012: does the check tell a text that misses the task so? Each with the task_fit expected. */
const FIT_CASES: Case[] = [
  {
    name: "good",
    level: "B1",
    ...BUSY_DAY,
    expected: "on_task",
    text:
      "Yesterday was very busy. I had four meetings before lunch, and then my manager asked me to finish a report. " +
      "I ran out of time, so I finished it at home. I was exhausted, but I was happy with the result.",
  },
  {
    name: "many-errors",
    level: "A2",
    ...WEEKEND,
    expected: "on_task",
    text: "Last weekend I go to park with sister. We was happy. We not eat ice cream because it cost much. After we go home and watch film.",
  },
  {
    name: "missing-part",
    level: "B1",
    ...FILM,
    expected: "partly",
    text: "I saw a film about a man who lives alone on Mars. He grows potatoes and waits for a ship.",
  },
  { name: "too-short", level: "A2", ...WEEKEND, expected: "partly", text: "I stayed at home." },
  { name: "too-short-2", level: "A2", ...WEEKEND, expected: "partly", text: "I visited my grandmother." },
  {
    name: "wrong-topic",
    level: "B1",
    ...BUSY_DAY,
    expected: "off_task",
    text: "My cat is called Tom. He is grey and very funny. He sleeps on my bed every night.",
  },
  {
    name: "same-theme",
    level: "B1",
    ...HOLIDAY,
    expected: "off_task",
    text: "Holidays are important for everyone. People need to rest because work is stressful.",
  },
  {
    name: "wrong-topic-a2",
    level: "A2",
    ...WEEKEND,
    expected: "off_task",
    text: "I have a big family. My brother is a doctor. I like pizza.",
  },
  { name: "random", level: "A2", ...WEEKEND, expected: "off_task", text: "hello yes good table go go" },
];

const CASES: Case[] = [
  ...FIT_CASES,
  {
    name: "v2-a2",
    expected: "on_task",
    level: "A2",
    task: "Write 3-5 sentences about your last weekend.",
    expressions: ["I went to", "It was fun"],
    text:
      "Last weekend I go to the park with my sister. We was very happy. The wether was nice and we eat ice cream. " +
      "I live in a big hose near the park. i like weekends",
  },
  {
    name: "v2-b1",
    expected: "on_task",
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
  const tag = `wreal-${c.name}-${Date.now().toString(36)}`;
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
  const email = `write-real-${c.name}-${Date.now().toString(36)}@verify.test`;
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
  // The headline as drawn: the h4 of an on-task or partly result, the off-task card's first line.
  const headline = (
    await page
      .locator("[data-testid=writing-check-headline] h4, [data-testid=writing-check-off-task] > div > p:first-child")
      .first()
      .textContent()
      .catch(() => null)
  )?.trim();
  console.log(`\n${c.name} (${c.level}): result after ${seconds} s at 360px; scrollWidth/innerWidth ${w}`);
  console.log(`  box: ${headings.join(" | ")}`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/writing-check-${c.name}.png`, fullPage: true });
  await ctx.close();

  const { data } = await admin.from("writing_checks").select("id, status, prompt_version, model, result, failure").eq("user_id", created.data.user.id);
  const rows: Outcome[] = [];
  for (const r of data ?? []) {
    const checkId = r.id;
    console.log(`  stored: ${r.status}, ${r.prompt_version}, ${r.model}${r.failure ? `, failure ${r.failure}` : ""}`);
    const res = (r.result ?? {}) as Record<string, unknown>;
    const fit = res.taskFit ?? res.task_fit ?? null;
    console.log(`  task_fit: expected ${c.expected}, actual ${String(fit)}${fit === c.expected ? "" : "  <-- MISMATCH"}`);
    console.log(`  headline: ${headline ?? "(none)"}`);
    console.log(`  summary: ${String(res.summary ?? "")}`);
    const strengths = (res.strengths ?? []) as { quote: string; note: string }[];
    console.log(`  strengths (${strengths.length}):`);
    for (const s of strengths) console.log(`    "${s.quote}" -- ${s.note}`);
    const errors = (res.errors ?? []) as { quote: string; correction: string; explanation: string }[];
    console.log(`  errors (${errors.length}):`);
    for (const e of errors) console.log(`    "${e.quote}" -> "${e.correction}" -- ${e.explanation}`);
    console.log(`  goal: ${String(res.goal ?? "")}`);
    // WRITE-012: a Russian sentence with «ты» and a word that may be a past-tense verb, for a person to read.
    for (const [field, text] of [
      ["summary", String(res.summary ?? "")],
      ["goal", String(res.goal ?? "")],
      ...strengths.map((s) => ["note", s.note]),
      ...errors.map((e) => ["explanation", e.explanation]),
    ]) {
      for (const sentence of text.split(/(?<=[.!?])\s+/)) {
        if (!/(?<![а-яё])ты(?![а-яё])/iu.test(sentence)) continue;
        const past = sentence.match(/(?<![а-яё])[а-яё]+(?:л|ла|ло|ли|лся|лась|лось|лись)(?![а-яё])/giu);
        if (past) console.log(`  FLAG ты + past? [${field}] ${past.join(", ")} | ${sentence}`);
      }
    }
    // WRITE-012: which headline kind, and whether improved holds a fix no listed error explains.
    let silent: { differs: boolean; words: string[] } | null = null;
    if (r.status === "done" && res.v === 1) {
      const stored = res as unknown as StoredWritingCheck;
      const h = writingHeadline(c.text, stored, String(checkId ?? ""));
      const corrected = correctedText(c.text, stored.errors);
      const differs = stored.taskFit !== "off_task" && hasSilentFix(c.text, stored);
      const words =
        differs && corrected !== null && stored.improved
          ? changedWords(corrected, stored.improved).filter((x) => x.changed).map((x) => x.text.trim())
          : [];
      silent = { differs, words };
      console.log(`  headline kind: ${h.kind}, variant ${h.variant}; listed errors ${stored.errors.length}`);
      if (stored.taskFit === "off_task") console.log("  improved vs corrected: n/a (off task)");
      else if (!differs) console.log("  improved vs corrected: same");
      else {
        console.log(`  improved vs corrected: DIFFER${corrected === null ? " (spans overlap)" : ""}${stored.improved ? "" : " (improved empty)"}`);
        console.log(`    corrected: ${corrected ?? "(none)"}`);
        console.log(`    improved:  ${stored.improved}`);
        console.log(`    words in improved not in corrected: ${words.length ? words.map((w) => `[${w}]`).join(" ") : "(none by word: case or punctuation only, or a word removed)"}`);
        if (corrected !== null) console.log(`    keys: ${JSON.stringify(matchKey(corrected))} vs ${JSON.stringify(matchKey(stored.improved))}`);
      }
    }
    if (VERBOSE) console.log(JSON.stringify(r.result, null, 2));
    rows.push({ name: c.name, level: c.level, expected: c.expected, promptVersion: r.prompt_version, headline: headline ?? null, silent, result: r.result });
  }
  return rows;
}

type Outcome = {
  name: string;
  level: string;
  expected: TaskFit;
  promptVersion: string;
  headline: string | null;
  silent?: { differs: boolean; words: string[] } | null;
  result: unknown;
};
const VERBOSE = process.env.WRITING_REAL_RUN_VERBOSE === "1";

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
    // A name listed twice runs twice (each run its own course, learner and call).
    const named = NAMES.length ? NAMES.map((n) => CASES.find((x) => x.name === n)).filter((x): x is Case => !!x) : CASES;
    const picked = named.filter((x) => LEVELS.length === 0 || LEVELS.includes(x.level));
    const unknown = NAMES.filter((n) => !CASES.some((x) => x.name === n));
    if (unknown.length) throw new Error(`unknown case names: ${unknown.join(", ")}`);
    if (picked.length === 0) throw new Error("no case matches WRITING_REAL_RUN_LEVELS / WRITING_REAL_RUN_NAMES");
    const outcomes: Outcome[] = [];
    for (const c of picked) {
      const s = await seed(admin, c);
      seeded.push(s);
      outcomes.push(...(await runCase(browser, admin, origin, c, s, users)));
    }
    await browser.close();
    const fitOk = outcomes.filter((o) => {
      const r = (o.result ?? {}) as Record<string, unknown>;
      return (r.taskFit ?? r.task_fit) === o.expected;
    }).length;
    console.log(`\ntask_fit as expected: ${fitOk} of ${outcomes.length} results (${picked.length} cases run)`);
    if (OUT) {
      writeFileSync(OUT, JSON.stringify(outcomes, null, 2));
      console.log(`outcomes written to ${OUT}`);
    }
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
