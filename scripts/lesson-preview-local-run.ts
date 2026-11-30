/**
 * The author's lesson preview on the learner's surface (docs/decisions/0276). LOCAL stack only: it
 * reads the stack's URL and keys (`supabase status`) and refuses any non-loopback URL.
 *
 *   npx tsx scripts/lesson-preview-local-run.ts
 *
 * Seeds a published course (lesson 1 published, with a chapter, an exercise and a voice task; lesson 2
 * a draft), a draft course with one lesson, an admin (the editor) and a learner who edits nothing. It
 * builds and serves the app (scripts/localServer.ts), then in Edge prints:
 *   - access: signed out (to /login), the learner (404) and the admin (renders; the positive control);
 *   - per state, at 360 and 1280: `scrollWidth/innerWidth`, the band's "Lesson N of M", the strip,
 *     the rail, the violet `--brand`, the display face;
 *   - an answered lesson: the completion card, the registration offer inside `[inert]`, the voice
 *     task's practice note;
 *   - rows written: lesson_attempts, lesson_opens and funnel_events before and after;
 *   - the stale notice after a newer draft, then a publish from a draft lesson's preview;
 *   - the old Studio preview URL's redirect.
 * Then it deletes every row and user it made and prints the counts.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { chromium, type Browser, type Page } from "@playwright/test";
import { PLAYGROUND_EXAMPLES } from "../lib/items/__fixtures__/playgroundExamples";
import { applyLocalStackEnv, killProcessTree, startLocalServer } from "./localServer";

const PORT = 4177;
const PASSWORD = "password123!";

const must = <T>(r: { data: T; error: { message: string } | null }, what: string): NonNullable<T> => {
  if (r.error || r.data === null || r.data === undefined) throw new Error(`${what}: ${r.error?.message ?? "no data"}`);
  return r.data as NonNullable<T>;
};

const selection = PLAYGROUND_EXAMPLES.find((e) => e.label === "selection — MCQ single")!.raw as Record<string, unknown>;

type User = { id: string; email: string };
type Seed = {
  tag: string;
  courseIds: string[];
  lessonIds: string[];
  published: { lessonId: string; versionId: string };
  draftLesson: { lessonId: string; versionId: string };
  draftCourse: { lessonId: string; versionId: string };
  courseId: string;
  admin: User;
  learner: User;
};

async function user(admin: SupabaseClient, email: string, role?: string): Promise<User> {
  const created = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  if (created.error || !created.data.user) throw new Error(`${email}: ${created.error?.message ?? "no user"}`);
  if (role) must(await admin.from("profiles").update({ role }).eq("id", created.data.user.id).select("id"), "role");
  return { id: created.data.user.id, email };
}

async function lesson(
  admin: SupabaseClient,
  courseId: string,
  ordinal: number,
  slug: string,
  title: string,
  document: unknown[],
  publish: boolean,
): Promise<{ lessonId: string; versionId: string }> {
  const row = must(
    await admin
      .from("lessons")
      .insert({ course_id: courseId, ordinal, title, slug, access_level: "anyone", description: `About ${title}.`, estimated_minutes: 12 })
      .select("id")
      .single(),
    `lesson ${slug}`,
  );
  const version = must(
    await admin.from("lesson_versions").insert({ lesson_id: row.id, document, source: "editor" }).select("id").single(),
    `version ${slug}`,
  );
  if (publish) {
    must(await admin.from("lessons").update({ published_version_id: version.id, published_item_count: 1 }).eq("id", row.id).select("id"), "publish");
  }
  return { lessonId: row.id, versionId: version.id };
}

async function seed(admin: SupabaseClient): Promise<Seed> {
  const tag = `prev-${Date.now().toString(36)}`;
  const course = must(
    await admin
      .from("courses")
      .insert({ slug: tag, title: "Preview check course", level: "B1", status: "published", format: "self_paced", subtitle: "s", cover_image_url: "c" })
      .select("id")
      .single(),
    "course",
  );
  const draft = must(
    await admin
      .from("courses")
      .insert({ slug: `${tag}-draft`, title: "Preview check draft course", level: "A2", status: "draft", format: "self_paced" })
      .select("id")
      .single(),
    "draft course",
  );
  const doc = (title: string) => [
    { id: "p0", kind: "theory", type: "prose", text: [{ text: `Intro to ${title}.` }] },
    { id: "h1", kind: "theory", type: "heading", level: 1, text: [{ text: "First chapter" }] },
    { id: "p1", kind: "theory", type: "prose", text: [{ text: "Read this, then answer." }] },
    { ...selection, id: "q1", kind: "practice" },
    { id: "vt1", kind: "task", type: "voice", prompt: [{ text: "Say what you did last weekend." }], maxSeconds: 60 },
  ];
  const published = await lesson(admin, course.id, 1, "one", "Lesson one", doc("lesson one"), true);
  const draftLesson = await lesson(admin, course.id, 2, "two", "Lesson two (draft)", doc("lesson two"), false);
  const draftCourse = await lesson(admin, draft.id, 1, "only", "Only lesson", doc("the only lesson"), false);
  return {
    tag,
    courseId: course.id,
    courseIds: [course.id, draft.id],
    lessonIds: [published.lessonId, draftLesson.lessonId, draftCourse.lessonId],
    published,
    draftLesson,
    draftCourse,
    admin: await user(admin, `${tag}-admin@verify.test`, "admin"),
    learner: await user(admin, `${tag}-learner@verify.test`),
  };
}

async function counts(admin: SupabaseClient, s: Seed): Promise<string> {
  const versions = [s.published.versionId, s.draftLesson.versionId, s.draftCourse.versionId];
  const attempts = (await admin.from("lesson_attempts").select("id", { count: "exact", head: true }).in("lesson_version_id", versions)).count;
  const opens = (await admin.from("lesson_opens").select("user_id", { count: "exact", head: true }).eq("user_id", s.admin.id)).count;
  const funnel = (await admin.from("funnel_events").select("id", { count: "exact", head: true })).count;
  return `lesson_attempts ${attempts}, lesson_opens (admin) ${opens}, funnel_events (all) ${funnel}`;
}

async function cleanup(admin: SupabaseClient, s: Seed): Promise<void> {
  await admin.from("lessons").update({ published_version_id: null }).in("id", s.lessonIds);
  await admin.from("lesson_versions").delete().in("lesson_id", s.lessonIds);
  await admin.from("lessons").delete().in("id", s.lessonIds);
  await admin.from("courses").delete().in("id", s.courseIds);
  await admin.auth.admin.deleteUser(s.admin.id);
  await admin.auth.admin.deleteUser(s.learner.id);
  const left = {
    courses: (await admin.from("courses").select("id", { count: "exact", head: true }).in("id", s.courseIds)).count,
    lessons: (await admin.from("lessons").select("id", { count: "exact", head: true }).in("id", s.lessonIds)).count,
    versions: (await admin.from("lesson_versions").select("id", { count: "exact", head: true }).in("lesson_id", s.lessonIds)).count,
    users: ((await admin.auth.admin.getUserById(s.admin.id)).data.user ? 1 : 0) + ((await admin.auth.admin.getUserById(s.learner.id)).data.user ? 1 : 0),
  };
  console.log(`cleanup: left courses ${left.courses}, lessons ${left.lessons}, versions ${left.versions}, users ${left.users}`);
}

const previewPath = (x: { lessonId: string; versionId: string }) => `/preview/lessons/${x.lessonId}?version=${x.versionId}`;

async function signIn(browser: Browser, origin: string, u: User, next: string): Promise<Page> {
  const page = await (await browser.newContext({ viewport: { width: 360, height: 800 } })).newPage();
  await page.goto(`${origin}/login?next=${encodeURIComponent(next)}`, { waitUntil: "networkidle" });
  await page.fill("#email", u.email);
  await page.fill("#password", PASSWORD);
  await page.click("button[type=submit]");
  await page.waitForURL((url) => url.pathname !== "/login", { timeout: 30_000 });
  return page;
}

async function describe(page: Page, label: string): Promise<void> {
  const info = await page.evaluate(() => {
    const h1 = document.querySelector("h1");
    const pills = Array.from(document.querySelectorAll("section span")).map((e) => e.textContent ?? "");
    return {
      widths: `${document.documentElement.scrollWidth}/${window.innerWidth}`,
      brand: getComputedStyle(document.documentElement).getPropertyValue("--brand").trim(),
      h1Font: h1 ? getComputedStyle(h1).fontFamily.split(",")[0] : "none",
      lang: document.documentElement.lang,
      position: pills.find((t) => /^Lesson \d+ of \d+$/.test(t.trim())) ?? "none",
      bar: document.body.innerText.includes("Preview: what a visitor sees"),
      footer: !!document.querySelector("footer"),
    };
  });
  // The rail is a lazy chunk from xl (1280px), the sheet an icon in the strip below it (0265).
  await page.waitForTimeout(800);
  const rail = await page.getByText("In this lesson", { exact: true }).first().isVisible().catch(() => false);
  const sheet = await page.getByRole("button", { name: "Contents" }).first().isVisible().catch(() => false);
  const strip = await page.getByRole("progressbar").count().catch(() => 0);
  console.log(
    `${label}: scrollWidth/innerWidth ${info.widths}; bar ${info.bar}; band "${info.position}"; --brand ${info.brand}; h1 font ${info.h1Font}; lang ${info.lang}; strip ${strip > 0}; rail ${rail}; sheet button ${sheet}; footer ${info.footer}`,
  );
}

async function main(): Promise<void> {
  applyLocalStackEnv("lesson-preview-local-run");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) throw new Error(`refusing: ${url} is not the local stack`);
  const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY ?? "", { auth: { persistSession: false } });

  const s = await seed(admin);
  console.log(`Supabase: ${url}. Seeded /courses/${s.tag}`);
  const { origin, proc } = await startLocalServer(PORT, url);
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    // Access.
    {
      const page = await (await browser.newContext()).newPage();
      await page.goto(`${origin}${previewPath(s.published)}`, { waitUntil: "networkidle" });
      const u = new URL(page.url());
      console.log(`signed out: landed on ${u.pathname}, next=${u.searchParams.get("next")}`);
    }
    {
      const page = await signIn(browser, origin, s.learner, "/");
      const res = await page.goto(`${origin}${previewPath(s.published)}`, { waitUntil: "networkidle" });
      console.log(`learner (edits nothing): HTTP ${res?.status()}, bar shown ${(await page.getByText("Preview: what a visitor sees").count()) > 0}`);
    }

    const page = await signIn(browser, origin, s.admin, previewPath(s.published));
    const before = await counts(admin, s);

    // States.
    for (const [label, x] of [
      ["published lesson", s.published],
      ["draft lesson in a published course", s.draftLesson],
      ["lesson in a draft course", s.draftCourse],
    ] as const) {
      for (const w of [360, 1280]) {
        await page.setViewportSize({ width: w, height: 900 });
        const res = await page.goto(`${origin}${previewPath(x)}`, { waitUntil: "networkidle" });
        if (res?.status() !== 200) console.log(`${label} ${w}: HTTP ${res?.status()}`);
        await describe(page, `${label} ${w}`);
      }
    }

    // The lesson played through, at 360.
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(`${origin}${previewPath(s.published)}`, { waitUntil: "networkidle" });
    console.log(`voice task: practice note ${await page.getByText("Practice only", { exact: false }).count()}, Record button ${await page.getByRole("button", { name: "Record" }).count()}`);
    await page.getByRole("radio", { name: "She goes to school every day." }).click();
    await page.getByRole("button", { name: "Check" }).click();
    await page.getByText("Lesson complete", { exact: false }).first().waitFor({ timeout: 15_000 });
    await page.waitForTimeout(1500);
    const offer = await page.evaluate(() => {
      const inert = document.querySelector("[inert]");
      return { inert: !!inert, hasOffer: !!inert && (inert.textContent ?? "").length > 0 };
    });
    console.log(`answered 360: scrollWidth/innerWidth ${await page.evaluate(() => `${document.documentElement.scrollWidth}/${window.innerWidth}`)}; inert offer ${offer.inert && offer.hasOffer}`);
    await page.setViewportSize({ width: 1280, height: 900 });
    console.log(`answered 1280: scrollWidth/innerWidth ${await page.evaluate(() => `${document.documentElement.scrollWidth}/${window.innerWidth}`)}`);
    await page.waitForTimeout(1000);
    console.log(`rows before: ${before}`);
    console.log(`rows after:  ${await counts(admin, s)}`);

    // Stale: a newer draft of lesson 1 saved after the preview opened.
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(`${origin}${previewPath(s.published)}`, { waitUntil: "networkidle" });
    console.log(`published version's preview: button "${(await page.getByRole("button", { name: /Publish/ }).innerText()).trim()}"`);
    const doc = must(await admin.from("lesson_versions").select("document").eq("id", s.draftLesson.versionId).single(), "doc") as { document: unknown[] };
    const newer = must(
      await admin.from("lesson_versions").insert({ lesson_id: s.draftLesson.lessonId, document: doc.document, source: "editor" }).select("id").single(),
      "newer",
    );
    await page.goto(`${origin}${previewPath(s.draftLesson)}`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Publish this version" }).click();
    await page.getByText("A newer draft was saved", { exact: false }).waitFor({ timeout: 15_000 });
    console.log(`stale 360: notice shown; scrollWidth/innerWidth ${await page.evaluate(() => `${document.documentElement.scrollWidth}/${window.innerWidth}`)}`);

    // Publish the newest version from its preview.
    await page.goto(`${origin}${previewPath({ lessonId: s.draftLesson.lessonId, versionId: newer.id })}`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Publish this version" }).click();
    await page.getByText("Published. Learners now get this version.").waitFor({ timeout: 15_000 });
    const pub = must(await admin.from("lessons").select("published_version_id").eq("id", s.draftLesson.lessonId).single(), "pub") as { published_version_id: string };
    console.log(`publish: lessons.published_version_id is the previewed version ${pub.published_version_id === newer.id}`);

    // The old Studio URL.
    await page.goto(`${origin}/studio/courses/${s.courseId}/lessons/${s.published.lessonId}/preview?version=${s.published.versionId}`, { waitUntil: "networkidle" });
    console.log(`old Studio URL: landed on ${new URL(page.url()).pathname}${new URL(page.url()).search}`);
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
