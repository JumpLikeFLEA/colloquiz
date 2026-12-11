/**
 * Audio counts toward done in the player (PLAY-027, docs/decisions/0310, 0312).
 * LOCAL stack only: it reads the stack's URL and keys and refuses any non-loopback URL.
 *
 *   node scripts/memGuard.mjs tsx scripts/audio-done-local-run.ts
 *
 * Writes two silent WAV clips into public/ (20 s and 6 s) and seeds one published course:
 *   - "Mixed" lesson: chapter "Listen first" (one 20 s clip, an audio-only chapter) and chapter
 *     "Practice" (one multiple-choice exercise and one 20 s clip);
 *   - "Audio only" lesson: one 6 s clip, no exercise, no chapter.
 * Builds and serves the app, runs `npm run viewport360` at 360 and 1280, then in Edge at 360 and
 * 1280, anonymous and signed in (a fresh scratch account per width), prints the strip's count,
 * each chapter row's state, the "Listened" lines, the completion card's heading and
 * scrollWidth/innerWidth: fresh, after a scrub to the end of the first clip, after a real listen
 * (played at 16x, so 20 s of media plays in ~1.3 s), after the exercise, after the second clip,
 * after a reload. Then where each listen was stored (localStorage, or lesson_listens rows).
 * Deletes every row and file it made and prints the counts.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { chromium, type Browser, type Page } from "@playwright/test";
import { PLAYGROUND_EXAMPLES } from "../lib/items/__fixtures__/playgroundExamples";
import { applyLocalStackEnv, killProcessTree, startLocalServer } from "./localServer";

const PORT = 4182;
const NAME_SHIM = { content: "window.__name = function (f) { return f; };" };
const PASSWORD = "play027-local-pass";
const FILES = { long: "public/play027-long.wav", short: "public/play027-short.wav" };

/** A silent 8 kHz, 8-bit mono PCM WAV of `seconds`. */
function silentWav(seconds: number): Buffer {
  const rate = 8000;
  const n = rate * seconds;
  const b = Buffer.alloc(44 + n, 128);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + n, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate, 28);
  b.writeUInt16LE(1, 32);
  b.writeUInt16LE(8, 34);
  b.write("data", 36);
  b.writeUInt32LE(n, 40);
  return b;
}

const raw = PLAYGROUND_EXAMPLES.find((e) => e.label === "selection — MCQ single")!.raw as Record<string, unknown>;
const heading = (id: string, text: string) => ({ id, kind: "theory", type: "heading", level: 1, text: [{ text }] });
const prose = (id: string, text: string) => ({ id, kind: "theory", type: "prose", text: [{ text }] });
const clip = (id: string, url: string) => ({ id, kind: "theory", type: "audio", url });

type Seed = { courseId: string; lessonIds: string[]; mixed: string; audioOnly: string };
const must = <T>(r: { data: T; error: { message: string } | null }, what: string): NonNullable<T> => {
  if (r.error || r.data === null || r.data === undefined) throw new Error(`${what}: ${r.error?.message ?? "no data"}`);
  return r.data as NonNullable<T>;
};

async function seed(admin: SupabaseClient, origin: string): Promise<Seed> {
  const tag = `aud-${Date.now().toString(36)}`;
  const long = `${origin}/play027-long.wav`;
  const short = `${origin}/play027-short.wav`;
  const course = must(
    await admin
      .from("courses")
      .insert({ slug: tag, title: "Audio done check", level: "B1", status: "published", format: "self_paced", subtitle: "s", cover_image_url: "c" })
      .select("id")
      .single(),
    "course",
  );
  const lessons = [
    {
      slug: "mixed",
      title: "Mixed",
      doc: [
        heading("ch-1", "Listen first"),
        clip("a-1", long),
        heading("ch-2", "Practice"),
        { ...raw, id: "x-1", kind: "practice" },
        clip("a-2", long),
      ],
      items: 1,
      clips: 2,
    },
    { slug: "audio-only", title: "Audio only", doc: [prose("p-1", "Listen to this."), clip("a-3", short)], items: 0, clips: 1 },
  ];
  const ids: string[] = [];
  for (const [i, l] of lessons.entries()) {
    const lesson = must(
      await admin
        .from("lessons")
        .insert({ course_id: course.id, ordinal: i + 1, title: l.title, slug: l.slug, access_level: "anyone" })
        .select("id")
        .single(),
      `lesson ${l.slug}`,
    );
    const version = must(
      await admin.from("lesson_versions").insert({ lesson_id: lesson.id, document: l.doc, source: "editor" }).select("id").single(),
      `version ${l.slug}`,
    );
    must(
      await admin
        .from("lessons")
        .update({ published_version_id: version.id, published_item_count: l.items, published_audio_count: l.clips })
        .eq("id", lesson.id)
        .select("id"),
      `publish ${l.slug}`,
    );
    ids.push(lesson.id);
  }
  return { courseId: course.id, lessonIds: ids, mixed: `/courses/${tag}/mixed`, audioOnly: `/courses/${tag}/audio-only` };
}

async function cleanup(admin: SupabaseClient, s: Seed, users: string[]): Promise<void> {
  for (const uid of users) {
    for (const t of ["lesson_listens", "lesson_attempts", "lesson_opens"]) await admin.from(t).delete().eq("user_id", uid);
    await admin.auth.admin.deleteUser(uid);
  }
  await admin.from("lessons").update({ published_version_id: null }).in("id", s.lessonIds);
  await admin.from("lesson_versions").delete().in("lesson_id", s.lessonIds);
  await admin.from("lessons").delete().in("id", s.lessonIds);
  await admin.from("courses").delete().eq("id", s.courseId);
  const count = async (t: string, col: string, vals: string[]) =>
    vals.length ? (await admin.from(t).select(col, { count: "exact", head: true }).in(col, vals)).count : 0;
  const usersLeft = (await Promise.all(users.map((u) => admin.auth.admin.getUserById(u)))).filter((r) => r.data.user).length;
  console.log(
    `cleanup: courses ${await count("courses", "id", [s.courseId])}, lessons ${await count("lessons", "id", s.lessonIds)}, ` +
      `lesson_versions ${await count("lesson_versions", "lesson_id", s.lessonIds)}, lesson_listens ${await count("lesson_listens", "user_id", users)}, ` +
      `lesson_attempts ${await count("lesson_attempts", "user_id", users)}, users ${usersLeft} left`,
  );
}

async function report(page: Page, width: number, label: string): Promise<void> {
  const strip = await page.locator('[role="progressbar"] + span').first().textContent().catch(() => null);
  let rows: string[] = [];
  const hasChapters = (await page.locator("details[data-chapter]").count()) > 0;
  if (hasChapters) {
    if (width < 1280) await page.getByRole("button", { name: "Contents" }).click();
    rows = await page.locator('nav[aria-label="Lesson contents"] a[href^="#chapter-"]').evaluateAll((as) =>
      as.map((a) => {
        const circle = a.firstElementChild!.className;
        const state = circle.includes("bg-highlight") ? "done" : circle.includes("border-current") ? "current" : "todo";
        return `${a.textContent} [${state}]`;
      }),
    );
    if (width < 1280) await page.keyboard.press("Escape");
  }
  const listened = await page.locator("[data-listened]").count();
  const card = await page.evaluate(() => {
    const h = [...document.querySelectorAll("h2")].map((e) => e.textContent ?? "");
    return h.find((t) => /left$|Lesson complete|Course complete/.test(t)) ?? "(none)";
  });
  const w = await page.evaluate(() => `${document.documentElement.scrollWidth}/${innerWidth}`);
  console.log(`  ${label.padEnd(16)} strip "${strip}"; ${rows.length ? `rows ${rows.join(" | ")}; ` : ""}Listened ${listened}; card "${card}"; ${w}`);
}

/** Drags the clip to its last half second and lets it end at normal speed: little is played. */
async function scrub(page: Page, index: number): Promise<void> {
  await page.evaluate(async (i) => {
    const a = document.querySelectorAll("audio")[i] as HTMLAudioElement;
    a.muted = true;
    await a.play();
    await new Promise((r) => (a.readyState >= 1 ? r(null) : a.addEventListener("loadedmetadata", r, { once: true })));
    a.currentTime = a.duration - 0.5;
    await new Promise((r) => a.addEventListener("ended", r, { once: true }));
  }, index);
  await page.waitForTimeout(500);
}

/** Plays the clip from the start to the end at 16x: all of it is played. */
async function listen(page: Page, index: number): Promise<void> {
  await page.evaluate(async (i) => {
    const a = document.querySelectorAll("audio")[i] as HTMLAudioElement;
    a.muted = true;
    a.currentTime = 0;
    a.playbackRate = 16;
    await a.play();
    await new Promise((r) => a.addEventListener("ended", r, { once: true }));
  }, index);
  await page.waitForTimeout(800);
}

async function stored(page: Page, admin: SupabaseClient, uid: string | null): Promise<string> {
  if (!uid) {
    const raw = await page.evaluate(() => localStorage.getItem("alliengll.listens.v1"));
    const n = raw ? (JSON.parse(raw) as { listens: unknown[] }).listens.length : 0;
    return `localStorage alliengll.listens.v1: ${n} listens`;
  }
  const { data } = await admin.from("lesson_listens").select("block_id, source").eq("user_id", uid);
  const local = await page.evaluate(() => localStorage.getItem("alliengll.listens.v1"));
  const pending = local ? (JSON.parse(local) as { listens: unknown[] }).listens.length : 0;
  return `lesson_listens rows: ${(data ?? []).map((r) => `${r.block_id}/${r.source}`).sort().join(", ") || "none"}; still pending locally: ${pending}`;
}

async function run(browser: Browser, admin: SupabaseClient, origin: string, s: Seed, width: number, uid: string | null, email: string | null) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  await ctx.addInitScript(NAME_SHIM);
  const page = await ctx.newPage();
  if (email) {
    await page.goto(`${origin}/login?next=${encodeURIComponent(s.mixed)}`, { waitUntil: "networkidle" });
    await page.fill("#email", email);
    await page.fill("#password", PASSWORD);
    await page.click("button[type=submit]");
    await page.waitForURL((url) => url.pathname === s.mixed, { timeout: 30_000 });
    await page.waitForLoadState("networkidle");
  } else {
    await page.goto(origin + s.mixed, { waitUntil: "networkidle" });
  }
  console.log(`\nEdge ${width}px, ${email ? "signed in" : "anonymous"} — Mixed:`);
  await report(page, width, "fresh");
  await scrub(page, 0);
  await report(page, width, "scrub clip 1");
  await listen(page, 0);
  await report(page, width, "listen clip 1");
  await page.getByRole("radio", { name: "She goes to school every day." }).click();
  await page.getByRole("button", { name: "Check" }).click();
  await page.waitForTimeout(500);
  await report(page, width, "exercise");
  await listen(page, 1);
  await report(page, width, "listen clip 2");
  await page.waitForTimeout(1000);
  await page.reload({ waitUntil: "networkidle" });
  await report(page, width, "reload");
  console.log(`  stored: ${await stored(page, admin, uid)}`);

  console.log(`Edge ${width}px, ${email ? "signed in" : "anonymous"} — Audio only:`);
  await page.goto(origin + s.audioOnly, { waitUntil: "networkidle" });
  await report(page, width, "fresh");
  await listen(page, 0);
  await report(page, width, "listen clip");
  await page.waitForTimeout(1000);
  await page.reload({ waitUntil: "networkidle" });
  await report(page, width, "reload");
  console.log(`  stored: ${await stored(page, admin, uid)}`);
  await ctx.close();
}

async function main(): Promise<void> {
  applyLocalStackEnv("audio-done-local-run");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) throw new Error(`refusing non-local Supabase URL: ${url}`);
  const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  if (!existsSync("public")) mkdirSync("public");
  writeFileSync(FILES.long, silentWav(20));
  writeFileSync(FILES.short, silentWav(6));
  const users: string[] = [];
  let s: Seed | null = null;
  const { origin, proc } = await startLocalServer(PORT, url);
  try {
    s = await seed(admin, origin);
    console.log(`Supabase ${url}; lessons ${s.mixed}, ${s.audioOnly}`);
    for (const width of ["360", "1280"]) {
      console.log(`\nnpm run viewport360 --width=${width}:`);
      spawnSync("npm", ["run", "viewport360", "--", `--base=${origin}`, `--width=${width}`, '--expect="Listen first"', s.mixed], {
        stdio: "inherit",
        shell: true,
      });
    }
    const browser = await chromium.launch({ channel: "msedge", headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
    for (const width of [360, 1280]) {
      await run(browser, admin, origin, s, width, null, null);
      const email = `play027-${width}-${Date.now().toString(36)}@verify.test`;
      const created = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
      if (created.error || !created.data.user) throw created.error ?? new Error("createUser");
      users.push(created.data.user.id);
      await run(browser, admin, origin, s, width, created.data.user.id, email);
    }
    await browser.close();
  } finally {
    killProcessTree(proc);
    if (s) await cleanup(admin, s, users);
    for (const f of Object.values(FILES)) if (existsSync(f)) unlinkSync(f);
    console.log(`files left: ${Object.values(FILES).filter(existsSync).length}`);
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
