/**
 * docs/decisions/0365: sign-in, sign-up and password reset in the saved language, with the EN/RU
 * switch in the paper frame's top bar, on both phone engines at 360px with touch (and at 1280px for
 * the bar's order).
 *
 * The Floyd entry (`/login` and `/signup` with a `next` outside /app, and `/reset-password` for
 * everyone): the header has a group "Language" with EN and RU; RU presses, renames the group «Язык»,
 * sets <html lang=ru>, shows the Russian heading, keeps the URL and survives a reload; EN returns.
 * The group is 44px high and right of the logo at 1280px; every header row at 360px keeps 8px of
 * slack (headerSlack), EN and RU.
 *
 * Then what a switch must keep (Behaviour 5): typed fields, the sign-up mode and URL after "Sign
 * up" replaced the URL (Acceptance 8(b), the hazard 0365 records), the forgot view, text typed while
 * the Server Action is held back 3s, an error by name, "Check your email" (the recover call is
 * stubbed, so no email is sent). A Supabase error in Russian, and a real sign-in in Russian.
 *
 * The Colloquiz entry (`/login`, `/signup`, `/login?next=/app`) with the cookie at "ru": English,
 * no switch, <html lang=en>.
 *
 * Signed out, and as prog002 (auth.setup's storage state) on /reset-password; one sign-in as
 * prog002 through the form. Nothing here writes but the language cookie and one session.
 */

import { expect, test, type Locator, type Page } from "@playwright/test";
import { PHONE_WIDTH } from "../playwright.config";
import { FIXTURE_PASSWORD } from "../scripts/fixtureSignIn";
import { FIXTURES, storageStatePath } from "./fixtures";
import { headerSlack } from "./headerSlack";

type Lang = "en" | "ru";
type Route = { path: string; heading: Record<Lang, string> };

const LOGIN = "/login?next=/";
const SIGNUP = "/signup?next=/";
const RESET = "/reset-password";
const HEADING = {
  login: { en: "Welcome back", ru: "С возвращением" },
  register: { en: "Create account", ru: "Создать аккаунт" },
  forgot: { en: "Reset password", ru: "Сброс пароля" },
  expired: { en: "Link expired", ru: "Ссылка устарела" },
  reset: { en: "Set a new password", ru: "Задайте новый пароль" },
  checkEmail: { en: "Check your email", ru: "Проверьте почту" },
} as const;

const GROUP_NAME: Record<Lang, string> = { en: "Language", ru: "Язык" };

const bar = (page: Page) => page.locator("header").first();
const group = (page: Page, lang: Lang) => bar(page).getByRole("group", { name: GROUP_NAME[lang], exact: true });
const anyGroup = (page: Page) => page.getByRole("group", { name: /^(Language|Язык)$/ });
const tapLang = (page: Page, from: Lang, to: Lang) => group(page, from).getByRole("button", { name: to.toUpperCase(), exact: true }).tap();
const heading = (page: Page) => page.getByRole("heading", { level: 1 });
const logo = (page: Page) => bar(page).getByRole("link", { name: "Floyd", exact: true });

async function setLang(page: Page, baseURL: string | undefined, lang: Lang) {
  await page.context().addCookies([{ name: "colloquiz_landing_lang", value: lang, url: baseURL ?? "" }]);
}

/** The path and query, decoded: the screen writes `next` with URLSearchParams, so `/` is `%2F`. */
const here = (page: Page) => {
  const u = new URL(page.url());
  return `${u.pathname}${decodeURIComponent(u.search)}`;
};

async function measure(page: Page, label: string) {
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  console.log(`[${test.info().project.name}] ${label}: scrollWidth/innerWidth ${m.sw}/${m.iw}`);
  expect(m.sw, `${label} scrolls sideways`).toBeLessThanOrEqual(PHONE_WIDTH);
}

/** Every header row at 360px has 8px or more to spare (0252's rule). */
async function barFits(page: Page, label: string) {
  const rows = await headerSlack(page);
  expect(rows.length, `${label}: nothing measured in the header`).toBeGreaterThan(0);
  for (const r of rows) console.log(`[${test.info().project.name}] ${label} row ${r.row} ${r.items}: need ${r.need} / box ${r.box}, slack ${r.slack}`);
  for (const r of rows) expect(r.slack, `${label} row ${r.row} (${r.items})`).toBeGreaterThanOrEqual(8);
}

/** The switch in `lang`: named for it, the button pressed, the other not, 44px high, and <html lang>. */
async function switchIs(page: Page, lang: Lang, label: string) {
  const g = group(page, lang);
  await expect(g, `${label}: the switch is named ${GROUP_NAME[lang]}`).toBeVisible();
  await expect(g.getByRole("button", { name: lang.toUpperCase(), exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(g.getByRole("button", { name: (lang === "en" ? "ru" : "en").toUpperCase(), exact: true })).toHaveAttribute("aria-pressed", "false");
  const box = await g.boundingBox();
  expect(box, `${label}: the switch has a box`).not.toBeNull();
  expect(box!.height, `${label}: the switch is 44px high`).toBeGreaterThanOrEqual(44);
  await expect(page.locator("html")).toHaveAttribute("lang", lang);
}

/** Acceptance 6 and 7 on one route. */
async function oneRoute(page: Page, baseURL: string | undefined, route: Route, who: string) {
  const label = `${who} ${route.path}`;
  await setLang(page, baseURL, "en");
  await page.goto(route.path, { waitUntil: "networkidle" });
  expect(here(page), `${label} stays put`).toBe(route.path);
  await switchIs(page, "en", `${label} en`);
  await expect(heading(page)).toHaveText(route.heading.en);
  await barFits(page, `${label} en`);
  await measure(page, `${label} en`);

  await tapLang(page, "en", "ru");
  await switchIs(page, "ru", `${label} → ru`);
  await expect(heading(page), `${label}: the Russian heading follows the switch`).toHaveText(route.heading.ru);
  expect(here(page), `${label}: the switch keeps the URL`).toBe(route.path);
  await barFits(page, `${label} ru`);
  await measure(page, `${label} ru`);

  await page.reload({ waitUntil: "networkidle" });
  await switchIs(page, "ru", `${label} ru, reloaded`);
  await expect(heading(page)).toHaveText(route.heading.ru);

  await tapLang(page, "ru", "en");
  await switchIs(page, "en", `${label} → en`);
  await expect(heading(page)).toHaveText(route.heading.en);
  expect(here(page)).toBe(route.path);
  await page.reload({ waitUntil: "networkidle" });
  await switchIs(page, "en", `${label} en, reloaded`);
}

/** At 1280px the switch is visible, 44px high and right of the logo (Acceptance 7). */
async function wideOrder(page: Page, route: Route, who: string) {
  const label = `${who} ${route.path} at 1280px`;
  await page.setViewportSize({ width: 1280, height: 900 });
  try {
    await page.goto(route.path, { waitUntil: "networkidle" });
    await expect(group(page, "en"), `${label}: the switch is there`).toBeVisible();
    const g = await group(page, "en").boundingBox();
    const l = await logo(page).boundingBox();
    expect(g, `${label}: the switch is visible`).not.toBeNull();
    expect(l, `${label}: the logo is visible`).not.toBeNull();
    expect(g!.height, `${label}: 44px high`).toBeGreaterThanOrEqual(44);
    expect(g!.x, `${label}: the switch is right of the logo`).toBeGreaterThan(l!.x + l!.width);
    console.log(`[${test.info().project.name}] ${label}: logo x ${Math.round(l!.x)}..${Math.round(l!.x + l!.width)} y ${Math.round(l!.y)}; switch x ${Math.round(g!.x)} h ${g!.height}`);
  } finally {
    await page.setViewportSize({ width: PHONE_WIDTH, height: page.viewportSize()?.height ?? 800 });
  }
}

/** RU, then EN: `check` holds after each. */
async function survivesBoth(page: Page, label: string, check: (lang: Lang) => Promise<void>) {
  await tapLang(page, "en", "ru");
  await switchIs(page, "ru", `${label} → ru`);
  await check("ru");
  await tapLang(page, "ru", "en");
  await switchIs(page, "en", `${label} → en`);
  await check("en");
}

const field = (page: Page, id: string): Locator => page.locator(`#${id}`);

test.describe.configure({ timeout: 120_000 });

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  for (const route of [
    { path: LOGIN, heading: HEADING.login },
    { path: SIGNUP, heading: HEADING.register },
    { path: RESET, heading: HEADING.expired },
  ]) {
    test(`the switch on ${route.path}`, async ({ page, baseURL }) => {
      await oneRoute(page, baseURL, route, "signed out");
      await wideOrder(page, route, "signed out");
    });
  }

  test("8(a) log in: a typed email and password stay", async ({ page, baseURL }) => {
    await setLang(page, baseURL, "en");
    await page.goto(LOGIN, { waitUntil: "networkidle" });
    await field(page, "email").fill("someone@example.com");
    await field(page, "password").fill("typed-secret");
    await survivesBoth(page, "8(a)", async (lang) => {
      await expect(field(page, "email")).toHaveValue("someone@example.com");
      await expect(field(page, "password")).toHaveValue("typed-secret");
      await expect(heading(page)).toHaveText(HEADING.login[lang]);
    });
  });

  test("8(b) sign up after the URL was replaced: every field, the tick, the mode and the URL stay", async ({ page, baseURL }) => {
    await setLang(page, baseURL, "en");
    await page.goto(LOGIN, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Sign up", exact: true }).tap();
    await expect(heading(page)).toHaveText(HEADING.register.en);
    expect(here(page), "Sign up replaces the URL").toBe(SIGNUP);
    const values: Record<string, string> = {
      name: "Anna Typed",
      email: "anna@example.com",
      city: "Berlin",
      password: "correct-horse-1",
      confirmPassword: "correct-horse-1",
    };
    for (const [id, v] of Object.entries(values)) await field(page, id).fill(v);
    await page.getByRole("checkbox").check();
    await survivesBoth(page, "8(b)", async (lang) => {
      await expect(heading(page), `8(b) ${lang}: still sign up`).toHaveText(HEADING.register[lang]);
      for (const [id, v] of Object.entries(values)) await expect(field(page, id), `8(b) ${lang}: #${id}`).toHaveValue(v);
      await expect(page.getByRole("checkbox"), `8(b) ${lang}: the tick`).toBeChecked();
      expect(here(page), `8(b) ${lang}: the URL`).toBe(SIGNUP);
    });
    await measure(page, "8(b) sign up en");
  });

  test("8(c) forgot: the typed email stays", async ({ page, baseURL }) => {
    await setLang(page, baseURL, "en");
    await page.goto(LOGIN, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Forgot password?", exact: true }).tap();
    await expect(heading(page)).toHaveText(HEADING.forgot.en);
    await field(page, "email").fill("forgot@example.com");
    await survivesBoth(page, "8(c)", async (lang) => {
      await expect(heading(page)).toHaveText(HEADING.forgot[lang]);
      await expect(field(page, "email")).toHaveValue("forgot@example.com");
    });
  });

  test("8(d) text typed while the Server Action is held back 3s stays", async ({ page, baseURL }) => {
    await setLang(page, baseURL, "en");
    await page.goto(LOGIN, { waitUntil: "networkidle" });
    await field(page, "email").fill("held@example.com");
    let held = 0;
    await page.route("**/*", async (route) => {
      const req = route.request();
      if (req.method() === "POST" && req.headers()["next-action"]) {
        held++;
        await new Promise((r) => setTimeout(r, 3000));
      }
      await route.continue();
    });
    await tapLang(page, "en", "ru");
    // The pressed button moves at once (useOptimistic), before the strings do.
    await expect(page.getByRole("button", { name: "RU", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(heading(page), "the strings wait for the re-render").toHaveText(HEADING.login.en);
    await field(page, "password").fill("typed-while-waiting");
    await expect(heading(page), "the strings change when the re-render lands").toHaveText(HEADING.login.ru, { timeout: 10_000 });
    expect(held, "the switch's Server Action was held back").toBe(1);
    await page.unroute("**/*");
    await switchIs(page, "ru", "8(d) held → ru");
    await expect(field(page, "email")).toHaveValue("held@example.com");
    await expect(field(page, "password"), "typed during the wait").toHaveValue("typed-while-waiting");
    await tapLang(page, "ru", "en");
    await switchIs(page, "en", "8(d) → en");
    await expect(field(page, "password")).toHaveValue("typed-while-waiting");
  });

  test("8(e) a mismatch error shown in English reads in Russian", async ({ page, baseURL }) => {
    await setLang(page, baseURL, "en");
    await page.goto(SIGNUP, { waitUntil: "networkidle" });
    await field(page, "name").fill("Anna");
    await field(page, "email").fill("mismatch@example.com");
    await field(page, "city").fill("Berlin");
    await field(page, "password").fill("correct-horse-1");
    await field(page, "confirmPassword").fill("correct-horse-2");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Create Account", exact: true }).tap();
    const box = page.locator("form p.bg-destructive-subtle");
    await expect(box).toHaveText("Passwords do not match");
    await survivesBoth(page, "8(e)", async (lang) => {
      await expect(box).toHaveText(lang === "ru" ? "Пароли не совпадают" : "Passwords do not match");
      await expect(field(page, "confirmPassword")).toHaveValue("correct-horse-2");
    });
  });

  test("9 forgot, stubbed: Check your email survives RU; «Вернуться ко входу» keeps next; EN keeps the paper look", async ({ page, baseURL }) => {
    let recovers = 0;
    await page.route("**/auth/v1/recover**", async (route) => {
      recovers++;
      await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    });
    await setLang(page, baseURL, "en");
    await page.goto(LOGIN, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Forgot password?", exact: true }).tap();
    await field(page, "email").fill("stub@example.com");
    await page.getByRole("button", { name: "Send reset link", exact: true }).tap();
    await expect(heading(page)).toHaveText(HEADING.checkEmail.en);
    expect(recovers, "the recover call was answered by the stub").toBe(1);
    await expect(page.getByText("stub@example.com", { exact: true })).toBeVisible();

    await tapLang(page, "en", "ru");
    await switchIs(page, "ru", "9 → ru");
    await expect(heading(page), "still Check your email").toHaveText(HEADING.checkEmail.ru);
    await expect(page.getByText("stub@example.com", { exact: true })).toBeVisible();
    await expect(page.getByText(/Мы отправили ссылку для сброса пароля на/)).toBeVisible();
    await measure(page, "9 check your email ru");

    await page.getByRole("button", { name: "Вернуться ко входу", exact: true }).tap();
    await expect(heading(page)).toHaveText(HEADING.login.ru);
    expect(here(page), "Back to sign in keeps next").toBe(LOGIN);

    await tapLang(page, "ru", "en");
    await switchIs(page, "en", "9 → en");
    await expect(heading(page)).toHaveText(HEADING.login.en);
    await expect(page.locator(".grid-paper"), "still the paper look").toBeVisible();
    await expect(logo(page)).toBeVisible();
  });

  test("10 a wrong password in Russian; a right one lands on /my", async ({ page, browser, baseURL }) => {
    await setLang(page, baseURL, "ru");
    await page.goto(LOGIN, { waitUntil: "networkidle" });
    await field(page, "email").fill(FIXTURES.prog002);
    await field(page, "password").fill("not-the-password-1");
    await page.getByRole("button", { name: "Войти", exact: true }).tap();
    await expect(page.locator("form p.bg-destructive-subtle")).toHaveText("Неверный email или пароль.");
    await measure(page, "10 wrong password ru");

    // A fresh context with the phone's width and touch, nobody signed in.
    const context = await browser.newContext({ baseURL, viewport: page.viewportSize() ?? undefined, hasTouch: true, storageState: { cookies: [], origins: [] } });
    try {
      await context.addCookies([{ name: "colloquiz_landing_lang", value: "ru", url: baseURL ?? "" }]);
      const fresh = await context.newPage();
      await fresh.goto("/login?next=/my", { waitUntil: "networkidle" });
      await expect(heading(fresh)).toHaveText(HEADING.login.ru);
      await fresh.locator("#email").fill(FIXTURES.prog002);
      await fresh.locator("#password").fill(FIXTURE_PASSWORD);
      await fresh.getByRole("button", { name: "Войти", exact: true }).tap();
      await fresh.waitForURL((u) => u.pathname === "/my", { timeout: 20_000 });
    } finally {
      await context.close();
    }
  });

  test("11 the Colloquiz entry with the cookie at ru: English, no switch, html lang en", async ({ page, baseURL }) => {
    await setLang(page, baseURL, "ru");
    for (const [path, text] of [
      ["/login", HEADING.login.en],
      ["/signup", HEADING.register.en],
      ["/login?next=/app", HEADING.login.en],
    ] as const) {
      await page.goto(path, { waitUntil: "networkidle" });
      await expect(page.getByText(text, { exact: true }).first(), `${path}: English`).toBeVisible();
      await expect(anyGroup(page), `${path}: no switch`).toHaveCount(0);
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
    }
    await page.goto("/login", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Sign up", exact: true }).tap();
    await expect(page.getByText(HEADING.register.en, { exact: true }).first()).toBeVisible();
    expect(here(page), "Sign up still changes the URL").toBe("/signup");
  });

  test("17 /signup?next=/app/s/x (the share page's link) with the cookie at ru: the Colloquiz entry, sign up, English", async ({ page, baseURL }) => {
    // app/(colloquiz)/(main)/app/s/[token]/page.tsx links here; the rewrite (next.config.ts) must
    // still give the Colloquiz entry in sign-up mode, with the URL the visitor followed.
    const path = "/signup?next=/app/s/x";
    await setLang(page, baseURL, "ru");
    await page.goto(path, { waitUntil: "networkidle" });
    expect(here(page), "the URL stays").toBe(path);
    await expect(page.getByText(HEADING.register.en, { exact: true }).first(), "Create account").toBeVisible();
    await expect(field(page, "name"), "sign-up mode: the name field").toBeVisible();
    await expect(field(page, "confirmPassword"), "sign-up mode: the confirm field").toBeVisible();
    await expect(page.getByRole("button", { name: "Create Account", exact: true })).toBeVisible();
    await expect(anyGroup(page), "no switch").toHaveCount(0);
    await expect(page.locator(".grid-paper"), "not the paper look").toHaveCount(0);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });

  test("12 /reset-password signed out in RU: «Вернуться ко входу» opens the Russian recovery_expired", async ({ page, baseURL }) => {
    await setLang(page, baseURL, "ru");
    await page.goto(RESET, { waitUntil: "networkidle" });
    await expect(heading(page)).toHaveText(HEADING.expired.ru);
    await page.getByRole("link", { name: "Вернуться ко входу", exact: true }).tap();
    await page.waitForURL((u) => u.pathname === "/login");
    expect(here(page)).toBe("/login?error=recovery_expired&next=/");
    await expect(page.locator("form p.bg-destructive-subtle")).toHaveText(
      "Ссылка для сброса пароля недействительна или устарела. Запросите новую через „Забыли пароль?“.",
    );
    await switchIs(page, "ru", "12 recovery_expired");
    await measure(page, "12 recovery_expired ru");
  });
});

test.describe("signed in as prog002", () => {
  test.use({ storageState: storageStatePath("prog002") });

  test("17 signed in, /signup still bounces: with next=/my to /my, without next off the auth routes", async ({ page }) => {
    // proxy.ts runs before the /signup rewrite, so it still sees /signup in authRoutes and sends a
    // signed-in visitor on (its `user && isAuthRoute` branch).
    await page.goto("/signup?next=/my", { waitUntil: "networkidle" });
    expect(new URL(page.url()).pathname, "/signup?next=/my lands on /my").toBe("/my");
    await page.goto("/signup", { waitUntil: "networkidle" });
    const landed = new URL(page.url()).pathname;
    console.log(`[${test.info().project.name}] signed in /signup landed on ${landed}`);
    expect(["/signup", "/login"], "/signup leaves the auth routes").not.toContain(landed);
  });

  test(`the switch on ${RESET}`, async ({ page, baseURL }) => {
    const route = { path: RESET, heading: HEADING.reset };
    await oneRoute(page, baseURL, route, "prog002");
    await wideOrder(page, route, "prog002");
  });

  test("12 /reset-password: both typed passwords survive RU, never submitted", async ({ page, baseURL }) => {
    let updates = 0;
    page.on("request", (req) => {
      if (new URL(req.url()).pathname.endsWith("/auth/v1/user") && req.method() === "PUT") updates++;
    });
    await setLang(page, baseURL, "en");
    await page.goto(RESET, { waitUntil: "networkidle" });
    await expect(heading(page)).toHaveText(HEADING.reset.en);
    await field(page, "password").fill("new-password-1");
    await field(page, "confirmPassword").fill("new-password-2");
    await survivesBoth(page, "12 reset", async (lang) => {
      await expect(heading(page)).toHaveText(HEADING.reset[lang]);
      await expect(field(page, "password")).toHaveValue("new-password-1");
      await expect(field(page, "confirmPassword")).toHaveValue("new-password-2");
    });
    expect(updates, "the form was never submitted").toBe(0);
  });
});
