/**
 * The voice exercise's local check (docs/decisions/0261 step 3). LOCAL stack only: it reads the
 * stack's URL and keys (`supabase status`) and refuses any non-loopback URL. It calls no AI
 * provider: the server runs with VOICE_ANALYSIS_MODE=paused, so a Check uploads and files the take
 * and the pipeline pauses it (0156 Decision 6), which is also the state that gives the check back.
 *
 *   npx tsx scripts/voice-exercise-local-run.ts
 *
 * It seeds one published self-paced course with an exercise and a weekly task, and three learners:
 *   fresh   nothing sent yet: records, checks, and is shown the check coming back once paused;
 *   closed  a checked take whose analysis is in progress: no recorder, after a reload too;
 *   failed  a checked take whose analysis failed: "You can check again".
 * and an editor of the course, who reads Studio's AI feedback list (0261 step 4): the closed
 * learner's exercise take carries "Exercise", and the same learner's weekly take (the control) does not.
 * It then builds and serves the app (scripts/localServer.ts, the budget's build stamp), drives Edge at
 * 360px with a fake microphone, prints `scrollWidth/innerWidth` and what each state shows, then
 * deletes every row, object and user it made and prints the counts.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { chromium, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { applyLocalStackEnv, killProcessTree, startLocalServer } from "./localServer";

const PORT = 4175;
const PASSWORD = "password123!";
const BUCKET = "voice-recordings";
const OGG = new Uint8Array([0x4f, 0x67, 0x67, 0x53, 0x00, 0x02, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);

type Seed = {
  tag: string;
  courseId: string;
  lessonId: string;
  path: string;
  users: Record<"fresh" | "closed" | "failed" | "editor", { id: string; email: string }>;
  objects: string[];
};

const must = <T>(r: { data: T; error: { message: string } | null }, what: string): NonNullable<T> => {
  if (r.error || r.data === null || r.data === undefined) throw new Error(`${what}: ${r.error?.message ?? "no data"}`);
  return r.data as NonNullable<T>;
};

async function seed(admin: SupabaseClient, url: string, anon: string): Promise<Seed> {
  const tag = `vex-${Date.now().toString(36)}`;
  const course = must(
    await admin
      .from("courses")
      .insert({ slug: tag, title: "Voice exercise check", level: "A2", status: "published", format: "self_paced", subtitle: "s", cover_image_url: "c" })
      .select("id")
      .single(),
    "course",
  );
  const lesson = must(
    await admin
      .from("lessons")
      .insert({ course_id: course.id, ordinal: 1, title: "Exercise lesson", slug: "exercise", access_level: "anyone" })
      .select("id")
      .single(),
    "lesson",
  );
  const document = [
    { id: "p1", kind: "theory", type: "prose", text: [{ text: "Say a few sentences about your weekend." }] },
    {
      id: "ex1",
      kind: "task",
      type: "voice",
      prompt: [{ text: "Tell us what you did last weekend." }],
      maxSeconds: 60,
      singleCheck: true,
      listenFor: ["give it a go"],
    },
    { id: "vt1", kind: "task", type: "voice", prompt: [{ text: "A weekly task, for comparison." }], maxSeconds: 60 },
  ];
  const version = must(
    await admin.from("lesson_versions").insert({ lesson_id: lesson.id, document, source: "editor" }).select("id").single(),
    "version",
  );
  must(await admin.from("lessons").update({ published_version_id: version.id }).eq("id", lesson.id).select("id"), "publish");

  const users = {} as Seed["users"];
  for (const name of ["fresh", "closed", "failed", "editor"] as const) {
    const email = `${tag}-${name}@verify.test`;
    const created = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
    if (created.error || !created.data.user) throw new Error(`user ${name}: ${created.error?.message ?? "no user"}`);
    users[name] = { id: created.data.user.id, email };
  }

  must(
    await admin.from("course_editors").insert({ course_id: course.id, user_id: users.editor.id, granted_by: users.editor.id }).select("user_id"),
    "editor grant",
  );

  // closed and failed: a real Check through the RPC, under each learner's own session. closed also
  // sends the weekly task, the control for Studio's "Exercise" pill.
  const objects: string[] = [];
  for (const [name, block] of [["closed", "ex1"], ["failed", "ex1"], ["closed", "vt1"]] as const) {
    const client = createClient(url, anon, { auth: { persistSession: false } });
    const signedIn = await client.auth.signInWithPassword({ email: users[name].email, password: PASSWORD });
    if (signedIn.error) throw new Error(`sign in ${name}: ${signedIn.error.message}`);
    const sub = randomUUID();
    const objectName = `${course.id}/${users[name].id}/${sub}.ogg`;
    must(await client.storage.from(BUCKET).upload(objectName, OGG, { contentType: "audio/ogg" }), `upload ${name}`);
    objects.push(objectName);
    const res = must(
      await client.rpc("submit_voice_recording", { p_submission_id: sub, p_lesson_id: lesson.id, p_block_id: block, p_object_name: objectName }),
      `check ${name} ${block}`,
    ) as { ok: boolean; error?: string; analysed?: boolean };
    if (!res.ok || !res.analysed) throw new Error(`check ${name}: ${JSON.stringify(res)}`);
    // closed's two takes (the exercise and the weekly control) stay in progress; failed's fails.
    if (name === "closed") {
      // In progress, with a lease far ahead, so no status poll reclaims and pauses it during the run.
      must(
        await admin
          .from("voice_analyses")
          .update({ status: "analysing", lease_until: new Date(Date.now() + 3_600_000).toISOString() })
          .eq("submission_id", sub)
          .select("submission_id"),
        "closed: analysing",
      );
    } else {
      must(await admin.rpc("voice_analysis_fail", { p_submission_id: sub, p_failure: "stt_error" }), "failed: fail");
    }
  }
  return { tag, courseId: course.id, lessonId: lesson.id, path: `/courses/${tag}/exercise`, users, objects };
}

async function cleanup(admin: SupabaseClient, s: Seed): Promise<void> {
  const ids = Object.values(s.users).map((u) => u.id);
  const subs = must(await admin.from("voice_submissions").select("object_name").eq("course_id", s.courseId), "read takes");
  const names = [...new Set([...s.objects, ...subs.map((r) => r.object_name).filter((n): n is string => !!n)])];
  // Objects the run itself uploaded (the fresh learner's Check), found by folder.
  for (const u of ids) {
    const listed = await admin.storage.from(BUCKET).list(`${s.courseId}/${u}`);
    for (const f of listed.data ?? []) names.push(`${s.courseId}/${u}/${f.name}`);
  }
  const unique = [...new Set(names)];
  if (unique.length > 0) must(await admin.storage.from(BUCKET).remove(unique), "remove objects");
  await admin.from("voice_object_deletions").delete().like("object_name", `${s.courseId}/%`);
  await admin.from("voice_submissions").delete().eq("course_id", s.courseId);
  await admin.from("voice_analysis_sends").delete().in("user_id", ids);
  await admin.from("lessons").update({ published_version_id: null }).eq("id", s.lessonId);
  await admin.from("lesson_versions").delete().eq("lesson_id", s.lessonId);
  await admin.from("lessons").delete().eq("id", s.lessonId);
  await admin.from("courses").delete().eq("id", s.courseId);
  for (const u of ids) await admin.auth.admin.deleteUser(u);
  const left = {
    courses: (await admin.from("courses").select("id", { count: "exact", head: true }).eq("slug", s.tag)).count,
    takes: (await admin.from("voice_submissions").select("id", { count: "exact", head: true }).eq("course_id", s.courseId)).count,
    sends: (await admin.from("voice_analysis_sends").select("id", { count: "exact", head: true }).in("user_id", ids)).count,
    users: (await Promise.all(ids.map((u) => admin.auth.admin.getUserById(u)))).filter((r) => r.data.user).length,
  };
  console.log(`cleanup: left courses ${left.courses}, takes ${left.takes}, sends ${left.sends}, users ${left.users}`);
}

const width = (page: Page) =>
  page.evaluate(() => `${document.documentElement.scrollWidth}/${window.innerWidth}`);
const card = (page: Page) => page.locator("#voice-ex1");
const has = async (page: Page, text: string | RegExp) => (await card(page).getByText(text).count()) > 0;

async function report(page: Page, label: string): Promise<void> {
  const record = await card(page).getByRole("button", { name: /^Record/ }).count();
  const check = await card(page).getByRole("button", { name: "Check this take" }).count();
  console.log(
    `${label}: scrollWidth/innerWidth ${await width(page)}; Record ${record}, Check ${check}, ` +
      `"Checked." ${await has(page, "Checked.")}, "check again" ${await has(page, /You can check again/)}`,
  );
}

async function signIn(page: Page, origin: string, email: string, path: string): Promise<void> {
  await page.goto(`${origin}/login?next=${encodeURIComponent(path)}`, { waitUntil: "networkidle" });
  await page.fill("#email", email);
  await page.fill("#password", PASSWORD);
  await page.click("button[type=submit]");
  await page.waitForURL((u) => u.pathname === path, { timeout: 20_000 });
  await card(page).waitFor();
}

async function recordTake(page: Page): Promise<void> {
  await card(page).getByRole("button", { name: /^Record/ }).first().click();
  await card(page).getByRole("button", { name: "Stop" }).waitFor();
  await page.waitForTimeout(1500);
  await card(page).getByRole("button", { name: "Stop" }).click();
  await card(page).getByRole("button", { name: "Record again" }).waitFor();
}

async function main(): Promise<void> {
  applyLocalStackEnv("voice-exercise-local-run");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) throw new Error(`refusing: ${url} is not the local stack`);
  const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY ?? "", { auth: { persistSession: false } });
  // Read by the server at request time (lib/voice/analysis/mode.ts); paused calls no provider.
  process.env.VOICE_ANALYSIS_MODE = "paused";

  const s = await seed(admin, url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "");
  console.log(`Supabase: ${url}. Seeded ${s.path}`);
  const { origin, proc } = await startLocalServer(PORT, url);
  const browser = await chromium.launch({
    channel: "msedge",
    headless: true,
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
  });
  try {
    const ctx = () => browser.newContext({ viewport: { width: 360, height: 800 }, permissions: ["microphone"] });

    // Anonymous: practice, with "Sign in to check".
    {
      const page = await (await ctx()).newPage();
      await page.goto(`${origin}${s.path}`, { waitUntil: "networkidle" });
      await recordTake(page);
      const link = await card(page).getByRole("link", { name: "Sign in to check" }).getAttribute("href");
      console.log(`anonymous after a take: scrollWidth/innerWidth ${await width(page)}; sign-in link ${link}`);
    }

    // fresh: record, confirm, check; then paused gives the check back.
    {
      const page = await (await ctx()).newPage();
      await signIn(page, origin, s.users.fresh.email, s.path);
      await report(page, "fresh, loaded");
      await recordTake(page);
      await recordTake(page);
      await report(page, "fresh, two takes");
      await card(page).getByRole("button", { name: "Check this take" }).first().click();
      console.log(`fresh, confirm open: scrollWidth/innerWidth ${await width(page)}; confirm ${await has(page, /You can check one take/)}`);
      const answer = page.waitForResponse((r) => r.url().endsWith("/api/voice/submissions") && r.request().method() === "POST");
      await card(page).getByRole("button", { name: "Yes, check it" }).click();
      console.log(`fresh, POST /api/voice/submissions: ${(await answer).status()}`);
      await card(page).getByText("Checked.").waitFor();
      await report(page, "fresh, checked");
      await card(page).getByText(/You can check again/).waitFor({ timeout: 30_000 });
      await report(page, "fresh, analysis paused");
      const rows = must(
        await admin.from("voice_submissions").select("id").eq("user_id", s.users.fresh.id).eq("block_id", "ex1"),
        "fresh rows",
      );
      const sends = must(
        await admin.from("voice_analysis_sends").select("counted, uncounted_reason").eq("user_id", s.users.fresh.id),
        "fresh sends",
      );
      console.log(`fresh, database: takes on ex1 ${rows.length}; sends ${JSON.stringify(sends)}`);
    }

    // closed: no recorder, and still none after a reload.
    {
      const page = await (await ctx()).newPage();
      await signIn(page, origin, s.users.closed.email, s.path);
      await page.waitForTimeout(2500);
      await report(page, "closed, loaded");
      await page.reload({ waitUntil: "networkidle" });
      await page.waitForTimeout(2500);
      await report(page, "closed, reloaded");
      const weekly = await page.locator("#voice-vt1").getByRole("button", { name: "Record" }).count();
      console.log(`closed, control: the weekly task's Record ${weekly}`);
    }

    // Studio, as the editor: the list marks the exercise's takes only.
    {
      const page = await (await ctx()).newPage();
      await page.goto(`${origin}/login`, { waitUntil: "networkidle" });
      await page.fill("#email", s.users.editor.email);
      await page.fill("#password", PASSWORD);
      await page.click("button[type=submit]");
      await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 20_000 });
      await page.goto(`${origin}/studio/voice?course=${s.courseId}`, { waitUntil: "networkidle" });
      const rows = page.locator("main ul > li");
      const total = await rows.count();
      const marked = await rows.filter({ has: page.getByText("Exercise", { exact: true }) }).count();
      const mainWidth = await page.evaluate(() => {
        const m = document.querySelector("main");
        return m ? `${m.scrollWidth}/${m.clientWidth}` : "none";
      });
      console.log(
        `studio list: scrollWidth/innerWidth ${await width(page)}, main ${mainWidth}; rows ${total}, with "Exercise" ${marked}`,
      );
    }

    // failed: the check comes back.
    {
      const page = await (await ctx()).newPage();
      await signIn(page, origin, s.users.failed.email, s.path);
      await card(page).getByText(/You can check again/).waitFor({ timeout: 15_000 });
      await report(page, "failed, loaded");
    }
  } finally {
    await browser.close();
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
