import { describe, expect, it } from "vitest";
import { authErrorText } from "@/lib/authErrorText";
import { templateSlots } from "@/lib/alliengll/templateParts";
import { authCopy } from "./authCopy";
import { authCopyRu } from "./authCopyRu";

/** docs/decisions/0365 — the two copies: Supabase's seven codes in Russian, Supabase's own text
 * otherwise and always in English, and the same slots in every template of both. */

const SEVEN: Record<string, string> = {
  invalid_credentials: "Неверный email или пароль.",
  email_not_confirmed: "Email ещё не подтверждён. Откройте ссылку из письма.",
  weak_password: "Пароль слишком простой или короткий. Выберите другой.",
  over_email_send_rate_limit: "Слишком много писем за короткое время. Попробуйте позже.",
  over_request_rate_limit: "Слишком много попыток. Подождите немного и попробуйте снова.",
  same_password: "Новый пароль должен отличаться от старого.",
  email_address_invalid: "Проверьте адрес почты.",
};

describe("Supabase's errors (Acceptance 3)", () => {
  it.each(Object.entries(SEVEN))("ru: %s gives its Russian line", (code, line) => {
    expect(authErrorText({ code, text: "Supabase's English" }, authCopyRu)).toBe(line);
  });

  it("ru lists exactly the seven", () => {
    expect(Object.keys(authCopyRu.supabaseErrors).sort()).toEqual(Object.keys(SEVEN).sort());
  });

  it.each(["user_banned", "toString", "constructor", undefined])("ru: code %s gives Supabase's text", (code) => {
    expect(authErrorText({ code, text: "Supabase's English" }, authCopyRu)).toBe("Supabase's English");
  });

  it.each([...Object.keys(SEVEN), "user_banned"])("en: %s gives Supabase's text", (code) => {
    expect(authErrorText({ code, text: "Invalid login credentials" }, authCopy)).toBe("Invalid login credentials");
  });

  it("an own key gives the copy's line in either language", () => {
    expect(authErrorText({ key: "passwordsMismatch" }, authCopy)).toBe("Passwords do not match");
    expect(authErrorText({ key: "passwordsMismatch" }, authCopyRu)).toBe("Пароли не совпадают");
    expect(authErrorText({ key: "oauth" }, authCopyRu)).toBe("Не удалось войти через Telegram или Google. Попробуйте ещё раз.");
  });
});

describe("templates", () => {
  const strings = (o: object, at = ""): [string, string][] =>
    Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [[`${at}${k}`, v] as [string, string]] : v && typeof v === "object" ? strings(v, `${at}${k}.`) : []));

  it("every Russian line has the slots its English twin has", () => {
    const ru = new Map(strings(authCopyRu));
    const en = strings(authCopy);
    expect(en.length).toBeGreaterThan(40);
    for (const [key, line] of en) expect(templateSlots(ru.get(key) ?? ""), key).toEqual(templateSlots(line));
  });

  it("the reused lines read as the sign-up offer's, and «вы» throughout", () => {
    expect(authCopyRu.consent).toBe("Мне есть 13 лет, и я принимаю {terms} и {privacy}.");
    const all = strings(authCopyRu).map(([, v]) => v).join("\n");
    expect(all).not.toMatch(/(^|[^а-яё])(ты|тебя|тебе|твой|твоя|твои)([^а-яё]|$)/i);
  });
});
