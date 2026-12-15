/**
 * The Visitor view on the learner's surface (AUTH-029, docs/decisions/0323). LOCAL stack only: it
 * reads the stack's URL and keys (`supabase status`) and refuses any non-loopback URL.
 *
 *   npx tsx scripts/lesson-visitor-view-local-run.ts
 *
 * Seeds a published self-paced course (lesson 1 open to anyone, 2 sign-in, 3 purchase, 4 a draft), a
 * published cohort course (lesson 1 open, lesson 2 purchase in week 1, a "How to join" link), an
 * admin (the editor) and a learner who edits nothing. It builds and serves the app
 * (scripts/localServer.ts), then in Edge prints:
 *   - access: signed out (to /login), the learner (404) and the admin (renders; the positive control);
 *   - per state, at 360 and 1280: `scrollWidth/innerWidth`, the `data-access` SQL returned, the bar,
 *     the band's "Lesson N of M", the violet `--brand`, the display face, the footer;
 *   - rows written: lesson_attempts, lesson_opens and funnel_events before and after;
 *   - the old Studio URL's redirect and the course editor's eye-link hrefs.
 * Then it deletes every row and user it made and prints the counts.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { chromium, type Browser, type Page } from "@playwright/test";
import { PLAYGROUND_EXAMPLES } from "../lib/items/__fixtures__/playgroundExamples";
import { applyLocalStackEnv, killProcessTree, startLocalServer } from "./localServer";

const PORT = 4178;
const PASSWORD = "password123!";

const must = <T>(r: { data: T; error: { message: string } | null }, what: string): NonNullable<T> => {
  if (r.error || r.data === null || r.data === undefined) throw new Error(`${what}: ${r.error?.message ?? "no data"}`);
  return r.data as NonNullable<T>;
};

const selection = PLAYGROUND_EXAMPLES.find((e) => e.label === "selection — MCQ single")!.raw as Record<string, unknown>;

type User = { id: string; email: string };
type Level = "anyone" | "signed_in" | "entitled";
type Seed = {
  tag: string;
  courseId: string;
  courseIds: string[];
  lessonIds: string[];
  versionIds: string[];
  open: string;
  signIn: string;
  paid: string;
  draft: string;
  cohortPaid: string;
  admin: User;
  learner: User;
};

async function user(admin: SupabaseClient, email: string, role?: string): Promise<User> {
  const created = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  if (created.error || !created.data.user) throw new Error(`${email}: ${created.error?.message ?? "no user"}`);
  if (role) must(await admin.from("profiles").update({ role }).eq("id", created.data.user.id).select("id"), "role");
  return { id: created.data.user.id, email };
}

const doc = (title: string) => [
  { id: "p0", kind: "theory", type: "prose", text: [{ text: `Intro to ${title}.` }] },
  { id: "p1", kind: "theory", type: "prose", text: [{ text: "Read this, then answer." }] },
  { ...selection, id: "q1", kind: "practice" },
];

async function lesson(
  admin: SupabaseClient,
  courseId: string,
  ordinal: number,
  slug: string,
  level: Level,
  publish: boolean,
  week: number | null = null,
): Promise<{ lessonId: string; versionId: string }> {
  const title = `Lesson ${slug}`;
  const row = must(
    await admin
      .from("lessons")
      .insert({ course_id: courseId, ordinal, title, slug, access_level: level, week, description: `About ${title}.`, estimated_minutes: 12 })
      .select("id")
      .single(),
    `lesson ${slug}`,
  );
  const version = must(
    await admin.from("lesson_versions").insert({ lesson_id: row.id, document: doc(title), source: "editor" }).select("id").single(),
    `version ${slug}`,
  );
  if (publish) {
    must(await admin.from("lessons").update({ published_version_id: version.id, published_item_count: 1 }).eq("id", row.id).select("id"), "publish");
  }
  return { lessonId: row.id, versionId: version.id };
}

async function seed(admin: SupabaseClient): Promise<Seed> {
  const tag = `vis-${Date.now().toString(36)}`;
  const course = must(
    await admin
      .from("courses")
      .insert({ slug: tag, title: "Visitor check course", level: "B1", status: "published", format: "self_paced", subtitle: "s", cover_image_url: "c" })
      .select("id")
      .single(),
    "course",
  );
  const cohort = must(
    await admin
      .from("courses")
      .insert({
        slug: `${tag}-cohort`,
        title: "Visitor check cohort",
        level: "B1",
        status: "published",
        format: "cohort",
        subtitle: "s",
        cover_image_url: "c",
        how_to_join_url: "https://example.com/join",
      })
      .select("id")
      .single(),
    "cohort course",
  );
  const l = [
    await lesson(admin, course.id, 1, "one", "anyone", true),
    await lesson(admin, course.id, 2, "two", "signed_in", true),
    await lesson(admin, course.id, 3, "three", "entitled", true),
    await lesson(admin, course.id, 4, "four", "signed_in", false),
    await lesson(admin, cohort.id, 1, "c-one", "anyone", true, 1),
    await lesson(admin, cohort.id, 2, "c-two", "entitled", true, 1),
  ];
  return {
    tag,
    courseId: course.id,
    courseIds: [course.id, cohort.id],
    lessonIds: l.map((x) => x.lessonId),
    versionIds: l.map((x) => x.versionId),
    open: l[0].lessonId,
    signIn: l[1].lessonId,
    paid: l[2].lessonId,
    draft: l[3].lessonId,
    cohortPaid: l[5].lessonId,
    admin: await user(admin, `${tag}-admin@verify.test`, "admin"),
    learner: await user(admin, `${tag}-learner@verify.test`),
  };
}

async function counts(admin: SupabaseClient, s: Seed): Promise<string> {
  const attempts = (await admin.from("lesson_attempts").select("id", { count: "exact", head: true }).in("lesson_version_id", s.versionIds)).count;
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

const visitorPath = (lessonId: string) => `/preview/lessons/${lessonId}/visitor`;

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
    const text = document.body.innerText;
    return {
      widths: `${document.documentElement.scrollWidth}/${window.innerWidth}`,
      access: document.querySelector("[data-access]")?.getAttribute("data-access") ?? "none",
      brand: getComputedStyle(document.documentElement).getPropertyValue("--brand").trim(),
      h1Font: h1 ? getComputedStyle(h1).fontFamily.split(",")[0] : "none",
      lang: document.documentElement.lang,
      position: pills.find((t) => /^Lesson \d+ of \d+$/.test(t.trim())) ?? "none",
      bar: text.includes("Visitor view: what a visitor who isn") ,
      level: ["Open to anyone", "Sign-in required", "Purchase required"].find((l) => text.includes(l)) ?? "none",
      canOpen: text.includes("can open this lesson"),
      cantReach: text.includes("Visitors can") && text.includes("reach this lesson yet"),
      signInHref: document.querySelector<HTMLAnchorElement>('a[href^="/login?next="]')?.getAttribute("href") ?? "none",
      joinHref: document.querySelector<HTMLAnchorElement>('a[href="https://example.com/join"]') ? "yes" : "no",
      footer: !!document.querySelector("footer"),
    };
  });
  console.log(
    `${label}: scrollWidth/innerWidth ${info.widths}; data-access ${info.access}; bar ${info.bar} (${info.level}); band "${info.position}"; can-open card ${info.canOpen}; can't-reach card ${info.cantReach}; sign-in link ${info.signInHref}; join link ${info.joinHref}; --brand ${info.brand}; h1 font ${info.h1Font}; lang ${info.lang}; footer ${info.footer}`,
  );
}

async function main(): Promise<void> {
  applyLocalStackEnv("lesson-visitor-view-local-run");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) throw new Error(`refusing: ${url} is not the local stack`);
  const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY ?? "", { auth: { persistSession: false } });

  const s = await seed(admin);
  console.log(`Supabase: ${url}. Seeded /courses/${s.tag} and /courses/${s.tag}-cohort`);
  const { origin, proc } = await startLocalServer(PORT, url);
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    // Access.
    {
      const page = await (await browser.newContext()).newPage();
      await page.goto(`${origin}${visitorPath(s.signIn)}`, { waitUntil: "networkidle" });
      const u = new URL(page.url());
      console.log(`signed out: landed on ${u.pathname}, next=${u.searchParams.get("next")}`);
    }
    {
      const page = await signIn(browser, origin, s.learner, "/");
      const res = await page.goto(`${origin}${visitorPath(s.signIn)}`, { waitUntil: "networkidle" });
      console.log(`learner (edits nothing): HTTP ${res?.status()}, bar shown ${(await page.getByText("Visitor view:").count()) > 0}`);
    }

    const page = await signIn(browser, origin, s.admin, visitorPath(s.signIn));
    const before = await counts(admin, s);

    for (const [label, id] of [
      ["sign-in lesson", s.signIn],
      ["paid lesson", s.paid],
      ["cohort paid lesson (week 1)", s.cohortPaid],
      ["open lesson", s.open],
      ["draft lesson", s.draft],
    ] as const) {
      for (const w of [360, 1280]) {
        await page.setViewportSize({ width: w, height: 900 });
        const res = await page.goto(`${origin}${visitorPath(id)}`, { waitUntil: "networkidle" });
        if (res?.status() !== 200) console.log(`${label} ${w}: HTTP ${res?.status()}`);
        await describe(page, `${label} ${w}`);
      }
    }
    await page.waitForTimeout(1000);
    console.log(`rows before: ${before}`);
    console.log(`rows after:  ${await counts(admin, s)}`);

    // The open lesson's card links to the preview of its published version.
    await page.goto(`${origin}${visitorPath(s.open)}`, { waitUntil: "networkidle" });
    const previewHref = await page.getByRole("link", { name: "Preview the lesson" }).getAttribute("href");
    console.log(`open lesson: "Preview the lesson" -> ${previewHref}`);

    // The old Studio URL and the course editor's eye links.
    await page.goto(`${origin}/studio/courses/${s.courseId}/lessons/${s.paid}/visitor`, { waitUntil: "networkidle" });
    console.log(`old Studio URL: landed on ${new URL(page.url()).pathname}`);
    await page.goto(`${origin}/studio/courses/${s.courseId}`, { waitUntil: "networkidle" });
    const eyes = await page.locator('a[title="Visitor view"]').evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    console.log(`course editor eye links: ${JSON.stringify(eyes)}`);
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
