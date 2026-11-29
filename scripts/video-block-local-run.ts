/**
 * The video block's local check (docs/decisions/0269). LOCAL stack only: it reads the stack's URL
 * and keys (`supabase status`) and refuses any non-loopback URL.
 *
 *   npx tsx scripts/video-block-local-run.ts
 *
 * It seeds one published self-paced course whose lesson has a video block with a clip (1:05-2:30),
 * and an admin. It builds and serves the app (scripts/localServer.ts), then in Edge:
 *   - the lesson page, anonymous, at 360 and 1280: the facade's iframe src after a click;
 *   - the Studio lesson editor as the admin, at 360 and 1280: the form's fields as loaded, a pasted
 *     watch link with `t=` (Start cleared first, so the link fills it), an end before the start
 *     (the schema's error after Save), then a good end, saved and reloaded;
 * printing `scrollWidth/innerWidth` (the document, and Studio's own scrolling `main`) and what each
 * state shows, and the stored block. Then it deletes every row and user it made and prints the counts.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { chromium, type Page } from "@playwright/test";
import { applyLocalStackEnv, killProcessTree, startLocalServer } from "./localServer";

const PORT = 4176;
const PASSWORD = "password123!";
const ID1 = "dQw4w9WgXcQ";
const ID2 = "9bZkp7q19f0";

type Seed = { tag: string; courseId: string; lessonId: string; path: string; editorPath: string; admin: { id: string; email: string } };

const must = <T>(r: { data: T; error: { message: string } | null }, what: string): NonNullable<T> => {
  if (r.error || r.data === null || r.data === undefined) throw new Error(`${what}: ${r.error?.message ?? "no data"}`);
  return r.data as NonNullable<T>;
};

async function seed(admin: SupabaseClient): Promise<Seed> {
  const tag = `vid-${Date.now().toString(36)}`;
  const course = must(
    await admin
      .from("courses")
      .insert({ slug: tag, title: "Video block check", level: "A2", status: "published", format: "self_paced", subtitle: "s", cover_image_url: "c" })
      .select("id")
      .single(),
    "course",
  );
  const lesson = must(
    await admin
      .from("lessons")
      .insert({ course_id: course.id, ordinal: 1, title: "Video lesson", slug: "video", access_level: "anyone" })
      .select("id")
      .single(),
    "lesson",
  );
  const document = [
    { id: "p1", kind: "theory", type: "prose", text: [{ text: "Watch the clip." }] },
    { id: "v1", kind: "theory", type: "video", youtubeId: ID1, start: 65, end: 150, caption: [{ text: "The clip" }] },
  ];
  const version = must(
    await admin.from("lesson_versions").insert({ lesson_id: lesson.id, document, source: "editor" }).select("id").single(),
    "version",
  );
  must(await admin.from("lessons").update({ published_version_id: version.id }).eq("id", lesson.id).select("id"), "publish");

  const email = `${tag}-admin@verify.test`;
  const created = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  if (created.error || !created.data.user) throw new Error(`admin: ${created.error?.message ?? "no user"}`);
  const id = created.data.user.id;
  must(await admin.from("profiles").update({ role: "admin" }).eq("id", id).select("id"), "admin role");
  return {
    tag,
    courseId: course.id,
    lessonId: lesson.id,
    path: `/courses/${tag}/video`,
    editorPath: `/studio/courses/${course.id}/lessons/${lesson.id}`,
    admin: { id, email },
  };
}

async function cleanup(admin: SupabaseClient, s: Seed): Promise<void> {
  await admin.from("lessons").update({ published_version_id: null }).eq("id", s.lessonId);
  await admin.from("lesson_versions").delete().eq("lesson_id", s.lessonId);
  await admin.from("lessons").delete().eq("id", s.lessonId);
  await admin.from("courses").delete().eq("id", s.courseId);
  await admin.auth.admin.deleteUser(s.admin.id);
  const left = {
    courses: (await admin.from("courses").select("id", { count: "exact", head: true }).eq("slug", s.tag)).count,
    versions: (await admin.from("lesson_versions").select("id", { count: "exact", head: true }).eq("lesson_id", s.lessonId)).count,
    users: (await admin.auth.admin.getUserById(s.admin.id)).data.user ? 1 : 0,
  };
  console.log(`cleanup: left courses ${left.courses}, versions ${left.versions}, users ${left.users}`);
}

const widths = (page: Page) =>
  page.evaluate(() => {
    const main = document.querySelector("main");
    const doc = `${document.documentElement.scrollWidth}/${window.innerWidth}`;
    return main ? `${doc}, main ${main.scrollWidth}/${main.clientWidth}` : doc;
  });

async function fields(page: Page): Promise<string> {
  const v = async (label: string) => page.getByLabel(label, { exact: true }).inputValue();
  return `link "${await v("YouTube link")}", start "${await v("Start (optional)")}", end "${await v("End (optional)")}"`;
}

async function lessonPage(page: Page, origin: string, s: Seed, w: number): Promise<void> {
  await page.setViewportSize({ width: w, height: 800 });
  await page.goto(`${origin}${s.path}`, { waitUntil: "networkidle" });
  const before = await widths(page);
  await page.getByRole("button", { name: /play/i }).first().click();
  const src = await page.locator("iframe").first().getAttribute("src");
  console.log(`lesson ${w}: scrollWidth/innerWidth ${before}; after click ${await widths(page)}; iframe src ${src}`);
}

async function main(): Promise<void> {
  applyLocalStackEnv("video-block-local-run");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) throw new Error(`refusing: ${url} is not the local stack`);
  const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY ?? "", { auth: { persistSession: false } });

  const s = await seed(admin);
  console.log(`Supabase: ${url}. Seeded ${s.path}`);
  const { origin, proc } = await startLocalServer(PORT, url);
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    {
      const page = await (await browser.newContext()).newPage();
      await lessonPage(page, origin, s, 360);
      await lessonPage(page, origin, s, 1280);
    }

    const page = await (await browser.newContext({ viewport: { width: 360, height: 800 } })).newPage();
    await page.goto(`${origin}/login?next=${encodeURIComponent(s.editorPath)}`, { waitUntil: "networkidle" });
    await page.fill("#email", s.admin.email);
    await page.fill("#password", PASSWORD);
    await page.click("button[type=submit]");
    await page.waitForURL((u) => u.pathname === s.editorPath, { timeout: 30_000 });
    const row = () => page.getByRole("button", { name: /dQw4w9WgXcQ|9bZkp7q19f0/ }).first();
    await row().waitFor();
    console.log(`editor row summary: "${await row().innerText()}"`);
    await row().click();
    await page.getByLabel("YouTube link", { exact: true }).waitFor();
    console.log(`editor 360 loaded: scrollWidth/innerWidth ${await widths(page)}; ${await fields(page)}`);

    await page.getByLabel("Start (optional)", { exact: true }).fill("");
    await page.getByLabel("YouTube link", { exact: true }).fill(`https://www.youtube.com/watch?v=${ID2}&t=1m30s`);
    console.log(`editor 360 pasted watch link: ${await fields(page)}`);

    await page.getByLabel("End (optional)", { exact: true }).fill("1:00");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByText("The end must be after the start").waitFor({ timeout: 15_000 });
    console.log(`editor 360 end before start, after Save: scrollWidth/innerWidth ${await widths(page)}; error shown`);

    await page.getByLabel("End (optional)", { exact: true }).fill("2:3");
    await page.getByLabel("Start (optional)", { exact: true }).focus();
    const unreadable = await page.getByText("Enter a time like 1:05").count();
    console.log(`editor 360 unreadable end, blurred: "Enter a time like 1:05" ${unreadable}; ${await widths(page)}`);

    await page.getByLabel("End (optional)", { exact: true }).fill("2:30");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByText("Saved.").waitFor({ timeout: 15_000 });
    await page.setViewportSize({ width: 1280, height: 900 });
    console.log(`editor 1280 saved, form open: scrollWidth/innerWidth ${await widths(page)}`);

    await page.reload({ waitUntil: "networkidle" });
    await row().waitFor();
    console.log(`editor after reload, row summary: "${await row().innerText()}"`);
    await row().click();
    console.log(`editor after reload: ${await fields(page)}`);

    const latest = must(
      await admin.from("lesson_versions").select("document").eq("lesson_id", s.lessonId).order("created_at", { ascending: false }).limit(1).single(),
      "latest version",
    ) as { document: { id: string }[] };
    console.log(`stored block: ${JSON.stringify(latest.document.find((b) => b.id === "v1"))}`);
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
