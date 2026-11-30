/**
 * The Studio Topics page's local check (AUTH-027, docs/decisions/0273). LOCAL stack only: it reads the
 * stack's URL and keys (`supabase status`) and refuses any non-loopback URL.
 *
 *   npx tsx scripts/topics-page-local-run.ts
 *
 * It seeds an admin and three seat holders (active with the Topics switch, active without it, lapsed
 * with it), builds and serves the app (scripts/localServer.ts), then in Edge:
 *   - as the admin at 360 and 1280: the list, the add form with a refusal, a topic added, edited,
 *     moved down and back up, retired (the Retired group opened) and restored; /studio/authors with
 *     the Topics switch turned on and off for a seat;
 *   - as each seat holder: whether /studio/topics renders or is Studio's 404, and whether the nav
 *     shows "Topics" (the admin's page is the positive control for every denial);
 * printing `scrollWidth/innerWidth` (document and Studio's scrolling `main`). It then deletes every row
 * and user it made and prints the counts.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { chromium, type Browser, type Page } from "@playwright/test";
import { applyLocalStackEnv, killProcessTree, startLocalServer } from "./localServer";

const PORT = 4177;
const PASSWORD = "password123!";
const CODE = "zz-verify-topic";

type User = { id: string; email: string };

async function makeUser(admin: SupabaseClient, tag: string, who: string, role?: "admin"): Promise<User> {
  const email = `${tag}-${who}@verify.test`;
  const created = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  if (created.error || !created.data.user) throw new Error(`${who}: ${created.error?.message ?? "no user"}`);
  const id = created.data.user.id;
  if (role) {
    const r = await admin.from("profiles").update({ role }).eq("id", id).select("id");
    if (r.error || !r.data?.length) throw new Error(`${who} role: ${r.error?.message ?? "no row"}`);
  }
  return { id, email };
}

async function seat(admin: SupabaseClient, u: User, name: string, opts: { topics: boolean; lapsed?: boolean }): Promise<void> {
  const expires = opts.lapsed ? new Date(Date.now() - 86_400_000).toISOString() : null;
  const r = await admin
    .from("author_seats")
    .insert({ user_id: u.id, public_name: name, expires_at: expires, can_manage_topics: opts.topics })
    .select("user_id");
  if (r.error || !r.data?.length) throw new Error(`seat ${name}: ${r.error?.message ?? "no row"}`);
}

const widths = (page: Page) =>
  page.evaluate(() => {
    const main = document.querySelector("main");
    const doc = `${document.documentElement.scrollWidth}/${window.innerWidth}`;
    return main ? `${doc}, main ${main.scrollWidth}/${main.clientWidth}` : doc;
  });

async function signIn(browser: Browser, origin: string, u: User, next: string, width = 360): Promise<Page> {
  const page = await (await browser.newContext({ viewport: { width, height: 800 } })).newPage();
  await page.goto(`${origin}/login?next=${encodeURIComponent(next)}`, { waitUntil: "networkidle" });
  await page.fill("#email", u.email);
  await page.fill("#password", PASSWORD);
  await page.click("button[type=submit]");
  await page.waitForURL((url) => url.pathname === next, { timeout: 30_000 });
  await page.waitForLoadState("networkidle");
  // Toasts are checked by text, never clicked: keep them from covering the controls under test.
  await page.addStyleTag({ content: "[data-sonner-toaster]{pointer-events:none !important}[data-sonner-toast]{pointer-events:none !important}" });
  return page;
}

async function navHasTopics(page: Page): Promise<number> {
  // The sidebar is a sheet below md: open it first, then count the link.
  await page.getByRole("button", { name: "Toggle sidebar" }).click();
  const n = await page.getByRole("link", { name: "Topics", exact: true }).count();
  await page.keyboard.press("Escape");
  return n;
}

async function main(): Promise<void> {
  applyLocalStackEnv("topics-page-local-run");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) throw new Error(`refusing: ${url} is not the local stack`);
  const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY ?? "", { auth: { persistSession: false } });

  const tag = `tp-${Date.now().toString(36)}`;
  const adm = await makeUser(admin, tag, "admin", "admin");
  const granted = await makeUser(admin, tag, "granted");
  const plain = await makeUser(admin, tag, "plain");
  const lapsed = await makeUser(admin, tag, "lapsed");
  await seat(admin, granted, "Granted Gina", { topics: true });
  await seat(admin, plain, "Plain Pat", { topics: false });
  await seat(admin, lapsed, "Lapsed Lou", { topics: true, lapsed: true });
  const before = (await admin.from("topics").select("code", { count: "exact", head: true })).count;
  console.log(`Supabase: ${url}. topics before: ${before}`);

  const { origin, proc } = await startLocalServer(PORT, url);
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    // ── the admin ────────────────────────────────────────────────────────
    const page = await signIn(browser, origin, adm, "/studio/topics");
    await page.getByRole("heading", { name: "Topics", exact: true }).waitFor();
    const rows = await page.locator('[data-studio="topic-row"]').count();
    console.log(`admin 360 list: ${rows} rows; scrollWidth/innerWidth ${await widths(page)}; nav "Topics" ${await navHasTopics(page)}`);

    // add form: a refusal (bad code), then a good add
    await page.getByPlaceholder("Movies and TV series").fill("Verify topic with a quite long English label");
    await page.getByPlaceholder("Фильмы и сериалы").fill("Проверка");
    const proposed = await page.getByLabel("Code", { exact: true }).inputValue();
    await page.getByLabel("Code", { exact: true }).fill("Bad Code");
    await page.getByRole("button", { name: "Add topic" }).click();
    await page.locator("p[role=alert]").waitFor();
    console.log(`admin 360 add form refusal: proposed "${proposed}"; "${await page.locator("p[role=alert]").innerText()}"; ${await widths(page)}`);
    await page.getByPlaceholder("Movies and TV series").fill("Verify topic");
    await page.getByLabel("Code", { exact: true }).fill(CODE);
    await page.getByRole("button", { name: "Add topic" }).click();
    await page.locator(`[data-code="${CODE}"]`).waitFor({ timeout: 15_000 });
    console.log(`admin 360 added: ${await page.locator('[data-studio="topic-row"]').count()} rows; ${await widths(page)}`);

    // a duplicate code: the RPC's own refusal as a toast
    await page.getByPlaceholder("Movies and TV series").fill("Another");
    await page.getByPlaceholder("Фильмы и сериалы").fill("Другой");
    await page.getByLabel("Code", { exact: true }).fill(CODE);
    await page.getByRole("button", { name: "Add topic" }).click();
    await page.getByText("A topic with that code already exists").first().waitFor({ timeout: 15_000 });
    console.log(`admin 360 code_taken toast shown; ${await widths(page)}`);

    // edit labels in place
    const card = page.locator(`[data-code="${CODE}"]`);
    await card.getByLabel(`English label for ${CODE}`).fill("Verify topic renamed");
    await card.getByRole("button", { name: "Save labels" }).click({ force: true });
    await page.getByText("Labels saved.").first().waitFor({ timeout: 15_000 });
    await page.waitForFunction((c) => (document.querySelector(`[data-code="${c}"] input`) as HTMLInputElement | null)?.value === "Verify topic renamed", CODE);
    console.log(`admin 360 labels saved and reloaded; ${await widths(page)}`);

    // move the new (last) topic up, then down: the order returns
    const order = () => page.locator('[data-studio="topic-row"] code').allInnerTexts();
    const o0 = await order();
    await card.getByRole("button", { name: /up$/ }).click({ force: true });
    await page.waitForFunction((p) => document.querySelectorAll('[data-studio="topic-row"] code')[p]?.textContent === "zz-verify-topic", o0.length - 2);
    const o1 = await order();
    await page.locator(`[data-code="${CODE}"]`).getByRole("button", { name: /down$/ }).click({ force: true });
    await page.waitForFunction((p) => document.querySelectorAll('[data-studio="topic-row"] code')[p]?.textContent === "zz-verify-topic", o0.length - 1);
    const o2 = await order();
    console.log(`admin 360 reorder: moved up ${o1.indexOf(CODE) === o0.length - 2}, back down ${JSON.stringify(o2) === JSON.stringify(o0)}`);

    // retire, open Retired, restore
    await page.locator(`[data-code="${CODE}"]`).getByRole("button", { name: "Retire" }).click({ force: true });
    await page.locator('[data-studio="retired-topics"]').waitFor({ timeout: 15_000 });
    await page.locator('[data-studio="retired-topics"] summary').click({ force: true });
    await page.locator(`[data-studio="retired-topics"] [data-code="${CODE}"]`).waitFor();
    console.log(`admin 360 retired group open: ${await widths(page)}`);
    await page.setViewportSize({ width: 1280, height: 900 });
    console.log(`admin 1280 retired group open: ${await widths(page)}`);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.locator(`[data-studio="retired-topics"]`).getByRole("button", { name: "Restore" }).click({ force: true });
    await page.locator('[data-studio="retired-topics"]').waitFor({ state: "detached", timeout: 15_000 });
    console.log(`admin 360 restored: ${await page.locator(`[data-studio="topic-row"][data-code="${CODE}"]`).count()} row back in the active list`);

    // the authors page: the Topics switch beside Course import
    await page.goto(`${origin}/studio/authors`, { waitUntil: "networkidle" });
    const sw = page.getByRole("switch", { name: "Topics: Plain Pat" });
    await sw.waitFor();
    console.log(`admin 360 authors: switch checked ${await sw.isChecked()}; ${await widths(page)}`);
    await sw.click({ force: true });
    await page.getByText("Topics allowed.").first().waitFor({ timeout: 15_000 });
    await page.waitForFunction(() => document.querySelector('[aria-label="Topics: Plain Pat"]')?.getAttribute("aria-checked") === "true");
    const stored = await admin.from("author_seats").select("can_manage_topics").eq("user_id", plain.id).single();
    console.log(`admin 360 authors: switched on, stored ${stored.data?.can_manage_topics}; ${await widths(page)}`);
    await page.getByRole("switch", { name: "Topics: Plain Pat" }).click({ force: true });
    await page.getByText("Topics turned off.").first().waitFor({ timeout: 15_000 });
    await page.waitForFunction(() => document.querySelector('[aria-label="Topics: Plain Pat"]')?.getAttribute("aria-checked") === "false");
    console.log(`admin 360 authors: switched off; ${await widths(page)}`);

    // ── the seat holders, each against the admin as the positive control ─
    for (const [label, u, expectPage] of [
      ["granted, active", granted, true],
      ["no switch, active", plain, false],
      ["switch on, lapsed", lapsed, false],
    ] as const) {
      const p = await signIn(browser, origin, u, "/studio");
      const nav = await navHasTopics(p);
      await p.goto(`${origin}/studio/topics`, { waitUntil: "networkidle" });
      const h = await p.getByRole("heading", { name: "Topics", exact: true }).count();
      const notFound = await p.getByText("Page not found").count();
      console.log(`${label}: nav "Topics" ${nav}; /studio/topics heading ${h}, "Page not found" ${notFound} (expected page ${expectPage}); ${await widths(p)}`);
      if (label === "granted, active") {
        // a write really goes through for the grant
        await p.getByPlaceholder("Movies and TV series").fill("Granted add");
        await p.getByPlaceholder("Фильмы и сериалы").fill("Добавлено");
        await p.getByLabel("Code", { exact: true }).fill("zz-verify-granted");
        await p.getByRole("button", { name: "Add topic" }).click();
        await p.locator('[data-code="zz-verify-granted"]').waitFor({ timeout: 15_000 });
        console.log(`granted: topic added through the grant; ${await widths(p)}`);
      }
      // direct API call as the holder: the RPC is the gate, whatever the page shows
      const res = await p.evaluate(async () => {
        const r = await fetch("/api/studio/topics", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "create", code: "zz-verify-direct", labelEn: "D", labelRu: "Д" }),
        });
        return `${r.status} ${JSON.stringify(await r.json())}`;
      });
      console.log(`${label}: direct POST create -> ${res}`);
    }
  } finally {
    await browser.close();
    killProcessTree(proc);
    await admin.from("topics").delete().like("code", "zz-verify-%");
    await admin.from("author_seats").delete().in("user_id", [granted.id, plain.id, lapsed.id]);
    for (const u of [adm, granted, plain, lapsed]) {
      const d = await admin.auth.admin.deleteUser(u.id);
      if (d.error) console.log(`cleanup: deleteUser ${u.email}: ${d.error.message}`);
    }
    const after = (await admin.from("topics").select("code", { count: "exact", head: true })).count;
    const left = (await admin.from("topics").select("code", { count: "exact", head: true }).like("code", "zz-verify-%")).count;
    const users = (await admin.from("author_seats").select("user_id", { count: "exact", head: true }).in("user_id", [granted.id, plain.id, lapsed.id])).count;
    console.log(`cleanup: topics ${before} -> ${after}, zz-verify left ${left} (users probe ${users})`);
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
