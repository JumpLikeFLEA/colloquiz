import { describe, expect, it, vi } from "vitest";
import { authCopyRu } from "../authCopyRu";

/** docs/decisions/0365 — /reset-password hands the Russian copy for "ru", none for "en" or no
 * cookie, and the switch in every case (it is the Floyd frame for everyone, 0222 D1). */
const state = vi.hoisted(() => ({ lang: "ru" as string | undefined, user: null as { id: string } | null }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (state.lang === undefined ? undefined : { value: state.lang }) }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: state.user } }) } }),
}));
vi.mock("./ResetPasswordScreen", () => ({ ResetPasswordScreen: () => null }));
vi.mock("@/app/(english)/setSurfaceLang", () => ({ setSurfaceLang: async () => {} }));

import ResetPasswordPage from "./page";

describe("ResetPasswordPage", () => {
  it("ru: the Russian copy and the switch, signed out and in", async () => {
    state.lang = "ru";
    for (const user of [null, { id: "u" }]) {
      state.user = user;
      const el = await ResetPasswordPage();
      expect(el.props.hasSession).toBe(!!user);
      expect(el.props.copy).toBe(authCopyRu);
      expect(el.props.lang).toBe("ru");
      expect(el.props.toggle.props).toMatchObject({ lang: "ru", label: "Язык", tall: true });
    }
  });

  it.each(["en", undefined])("%s: no copy, the switch in English", async (lang) => {
    state.lang = lang;
    state.user = null;
    const el = await ResetPasswordPage();
    expect(el.props.copy).toBeUndefined();
    expect(el.props.lang).toBe("en");
    expect(el.props.toggle.props).toMatchObject({ lang: "en", label: "Language" });
  });
});
