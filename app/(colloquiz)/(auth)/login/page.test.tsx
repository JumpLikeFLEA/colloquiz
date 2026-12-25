import { describe, expect, it, vi } from "vitest";
import { authCopyRu } from "../authCopyRu";

/**
 * ANON-016 — /login hands `next` to AuthScreen alongside error and notice.
 * docs/decisions/0365 — and, on the Floyd entry only, the saved language, its copy for "ru" and
 * the switch; the Colloquiz entry gets neither, whatever the cookie says.
 */
const cookie = vi.hoisted(() => ({ lang: "ru" as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (cookie.lang === undefined ? undefined : { value: cookie.lang }) }),
}));
vi.mock("../AuthScreen", () => ({ AuthScreen: () => null }));
// The switch's Server Action module reads next/headers to write; never called here.
vi.mock("@/app/(english)/setSurfaceLang", () => ({ setSurfaceLang: async () => {} }));

import LoginPage from "./page";

const login = (params: Record<string, string>) => LoginPage({ searchParams: Promise.resolve(params) });

describe("LoginPage", () => {
  it.each([
    [{ error: "confirm_expired", next: "/courses/c/l" }, "confirm_expired"],
    [{ notice: "confirmed_sign_in", next: "/courses/c/l" }, null],
  ])("passes next with %j", async (params, _e) => {
    cookie.lang = "en";
    const el = await login(params);
    expect(el.props.redirectTo).toBe("/courses/c/l");
    expect(el.props.initialError ?? el.props.initialNotice).toBeTruthy();
  });

  it("passes the error by name, and nothing for an unknown or inherited one", async () => {
    cookie.lang = "en";
    expect((await login({ error: "recovery_expired", next: "/" })).props.initialError).toBe("recovery_expired");
    expect((await login({ error: "oauth" })).props.initialError).toBe("oauth");
    expect((await login({ error: "nope", next: "/" })).props.initialError).toBeNull();
    expect((await login({ error: "toString", next: "/" })).props.initialError).toBeNull();
  });

  it.each(["/", "/courses/c/l"])("next=%s with ru: the Russian copy, the switch and the Russian notice", async (next) => {
    cookie.lang = "ru";
    const el = await login({ next, notice: "account_deleted" });
    expect(el.props.copy).toBe(authCopyRu);
    expect(el.props.lang).toBe("ru");
    expect(el.props.toggle).toBeTruthy();
    expect(el.props.toggle.props).toMatchObject({ lang: "ru", label: "Язык", tall: true });
    expect(el.props.initialNotice).toBe("Ваш аккаунт закрыт, личные данные удалены.");
  });

  it("next=/ with en or no cookie: the switch, no copy (English is the default)", async () => {
    for (const lang of ["en", undefined]) {
      cookie.lang = lang;
      const el = await login({ next: "/" });
      expect(el.props.copy).toBeUndefined();
      expect(el.props.lang).toBe("en");
      expect(el.props.toggle.props).toMatchObject({ lang: "en", label: "Language" });
    }
  });

  it.each([undefined, "/app", "/app/x"])("next=%s with ru: neither the copy nor the switch", async (next) => {
    cookie.lang = "ru";
    const el = await login(next === undefined ? { notice: "account_deleted" } : { next, notice: "account_deleted" });
    expect(el.props.copy).toBeUndefined();
    expect(el.props.toggle).toBeUndefined();
    expect(el.props.lang).toBeUndefined();
    expect(el.props.initialNotice).toContain("Thanks for using Colloquiz");
  });
});

describe("/signup, rewritten to /login?mode=register (next.config.ts)", () => {
  it("mode=register&next=/ with ru: sign up, the Russian copy and the switch", async () => {
    cookie.lang = "ru";
    const el = await login({ mode: "register", next: "/" });
    expect(el.props.initialMode).toBe("register");
    expect(el.props.copy).toBe(authCopyRu);
    expect(el.props.toggle.props).toMatchObject({ lang: "ru", label: "Язык", tall: true });
  });

  it.each([undefined, "/app", "/app/x"])("mode=register, next=%s with ru: sign up, neither", async (next) => {
    cookie.lang = "ru";
    const el = await login(next === undefined ? { mode: "register" } : { mode: "register", next });
    expect(el.props.initialMode).toBe("register");
    expect(el.props.copy).toBeUndefined();
    expect(el.props.toggle).toBeUndefined();
  });

  it("any other mode, or none, is log in", async () => {
    cookie.lang = "en";
    expect((await login({ next: "/" })).props.initialMode).toBe("login");
    expect((await login({ mode: "forgot", next: "/" })).props.initialMode).toBe("login");
  });
});
