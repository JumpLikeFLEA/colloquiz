import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { templateParts } from "@/lib/alliengll/templateParts";
import { AuthScreen } from "./AuthScreen";
import { authCopy, type AuthCopy } from "./authCopy";
import { authCopyRu } from "./authCopyRu";

/**
 * docs/decisions/0365 — the sign-in screen in the saved language. Given the Russian copy (the page
 * hands it on the Floyd entry), every mode shows its Russian strings and none of authCopy.ts's
 * English; an error already on screen, kept by name, re-renders in Russian without a remount; the
 * page's switch sits in the frame's header. With no copy, AuthScreen.test.tsx covers today's
 * English unchanged.
 */

const auth = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  signInWithOAuth: vi.fn(),
}));

vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
// next/font's loaders only run under Next's compiler; vitest has none.
vi.mock("@/app/displayFonts", () => ({
  unbounded: { variable: "font-unbounded-test", className: "", style: {} },
  caveat: { variable: "font-caveat-test", className: "", style: {} },
}));
vi.mock("@/app/bodyFont", () => ({ bodyFont: { variable: "font-montserrat-test", className: "", style: {} } }));

beforeEach(() => {
  auth.signInWithPassword.mockResolvedValue({ error: null });
  auth.signUp.mockResolvedValue({ data: { session: null }, error: null });
  auth.resetPasswordForEmail.mockResolvedValue({ error: null });
  auth.signInWithOAuth.mockResolvedValue({ error: null });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

/** A template as the screen shows it: each slot replaced by its text. */
function filled(template: string, slots: Record<string, string>): string {
  return templateParts(template)
    .map((p) => ("text" in p ? p.text : slots[p.slot]))
    .join("");
}

/** Everything a reader meets: the text, the placeholders and the accessible names. */
function shown(container: HTMLElement): string {
  const attrs = [...container.querySelectorAll("[placeholder], [aria-label]")].flatMap((e) => [
    e.getAttribute("placeholder") ?? "",
    e.getAttribute("aria-label") ?? "",
  ]);
  return [container.textContent ?? "", ...attrs].join("\n");
}

/** authCopy.ts's English, as pieces: each string, a template's text between its slots, trimmed.
 * Pieces the Russian copy shares (Email, Google, the placeholder address) are not English-only. */
function englishPieces(): string[] {
  const ru = new Set<string>();
  const collect = (value: unknown, out: Set<string>) => {
    if (typeof value === "string") {
      for (const p of templateParts(value)) if ("text" in p && p.text.trim()) out.add(p.text.trim());
    } else if (value && typeof value === "object") for (const v of Object.values(value)) collect(v, out);
  };
  collect(authCopyRu, ru);
  const en = new Set<string>();
  collect(authCopy, en);
  return [...en].filter((p) => !ru.has(p) && p !== "." && p !== "and");
}

function expectNoEnglish(container: HTMLElement) {
  const text = shown(container);
  for (const piece of englishPieces()) {
    const escaped = piece.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    expect(text, `English left on screen: "${piece}"`).not.toMatch(new RegExp(`(^|[^A-Za-z])${escaped}([^A-Za-z]|$)`));
  }
}

function expectAll(container: HTMLElement, strings: string[]) {
  const text = shown(container);
  for (const s of strings) expect(text, `missing: "${s}"`).toContain(s.trim());
}

const RU = authCopyRu;
const consentRu = filled(RU.consent, { terms: RU.termsLink, privacy: RU.privacyLink });
const oauthConsentRu = filled(RU.oauthConsent, { terms: RU.oauthTermsLink, privacy: RU.oauthPrivacyLink });

const ru = (props: Partial<Parameters<typeof AuthScreen>[0]> = {}) => (
  <AuthScreen initialMode="login" redirectTo="/" lang="ru" copy={authCopyRu} {...props} />
);

describe("AuthScreen in Russian, every mode (Acceptance 1)", () => {
  it("log in", () => {
    const { container } = render(ru());
    expectAll(container, [
      RU.loginHeading, RU.loginSub, RU.oauthTelegram, RU.oauthGoogle, RU.orDivider, RU.emailLabel, RU.emailPlaceholder,
      RU.passwordLabel, RU.forgotLink, RU.loginSubmit, RU.noAccount, RU.toRegister, RU.footnote,
    ]);
    expectNoEnglish(container);
  });

  it("sign up", () => {
    const { container } = render(ru({ initialMode: "register" }));
    expectAll(container, [
      RU.registerHeading, RU.registerSub, RU.oauthTelegram, oauthConsentRu, RU.orDivider, RU.nameLabel, RU.namePlaceholder,
      RU.emailLabel, RU.cityLabel, RU.cityPlaceholder, RU.passwordLabel, RU.confirmPasswordLabel, consentRu,
      RU.registerSubmit, RU.haveAccount, RU.toLogin, RU.footnote,
    ]);
    expect(consentRu).toBe("Мне есть 13 лет, и я принимаю Условия использования и Политику конфиденциальности.");
    expectNoEnglish(container);
  });

  it("forgot", () => {
    const { container } = render(ru());
    fireEvent.click(screen.getByRole("button", { name: RU.forgotLink }));
    expectAll(container, [RU.forgotHeading, RU.forgotSub, RU.emailLabel, RU.forgotSubmit, RU.rememberPassword, RU.backToSignIn]);
    expectNoEnglish(container);
  });

  it("Check your email after a reset", async () => {
    const { container } = render(ru());
    fireEvent.click(screen.getByRole("button", { name: RU.forgotLink }));
    fireEvent.change(screen.getByLabelText(RU.emailLabel), { target: { value: "ann@example.com" } });
    fireEvent.submit(container.querySelector("form")!);
    await screen.findByRole("heading", { name: RU.checkEmailTitle });
    expectAll(container, [
      RU.checkEmailTitle,
      filled(RU.checkEmailForgot, { email: "ann@example.com" }),
      RU.backToSignIn, RU.wrongEmail, RU.tryAgain,
    ]);
    expectNoEnglish(container);
  });

  it("Check your email after a sign-up", async () => {
    const { container } = render(ru({ initialMode: "register" }));
    fireEvent.change(screen.getByLabelText(RU.nameLabel), { target: { value: "Анна" } });
    fireEvent.change(screen.getByLabelText(RU.emailLabel), { target: { value: "ann@example.com" } });
    fireEvent.change(screen.getByLabelText(RU.cityLabel), { target: { value: "Берлин" } });
    fireEvent.change(screen.getByLabelText(RU.passwordLabel), { target: { value: "correct-horse-1" } });
    fireEvent.change(screen.getByLabelText(RU.confirmPasswordLabel), { target: { value: "correct-horse-1" } });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.submit(container.querySelector("form")!);
    await screen.findByRole("heading", { name: RU.checkEmailTitle });
    expectAll(container, [
      RU.checkEmailTitle,
      filled(RU.checkEmailRegister, { email: "ann@example.com" }),
      RU.backToSignIn, RU.wrongEmail, RU.tryAgain,
    ]);
    expectNoEnglish(container);
  });

  it("the loading labels", async () => {
    let finish: (v: unknown) => void = () => {};
    auth.signInWithPassword.mockReturnValue(new Promise((r) => (finish = r)));
    const { container } = render(ru());
    fireEvent.submit(container.querySelector("form")!);
    expect(await screen.findByText(RU.loginSubmitting)).toBeTruthy();
    await act(async () => finish({ error: { code: "invalid_credentials", message: "Invalid login credentials" } }));
  });

  it("the page's switch sits in the frame's header, and the frame carries lang", () => {
    const { container } = render(ru({ toggle: <div role="group" aria-label="Язык" /> }));
    expect(container.querySelector("header [role=group][aria-label='Язык']")).not.toBeNull();
    expect(container.querySelector("[lang=ru]")).not.toBeNull();
  });
});

describe("an error on screen follows a re-render in the new language (Acceptance 4)", () => {
  type Props = Parameters<typeof AuthScreen>[0];
  const en = (props: Partial<Props>): Props => ({ initialMode: "register", redirectTo: "/", ...props });
  const inRu = (props: Props): Props => ({ ...props, lang: "ru", copy: authCopyRu });
  const errorBox = (container: HTMLElement) => container.querySelector("form p.bg-destructive-subtle")?.textContent;

  function fillSignup(confirm: string) {
    fireEvent.change(screen.getByLabelText(authCopy.nameLabel), { target: { value: "Ann" } });
    fireEvent.change(screen.getByLabelText(authCopy.emailLabel), { target: { value: "ann@example.com" } });
    fireEvent.change(screen.getByLabelText(authCopy.cityLabel), { target: { value: "Belgrade" } });
    fireEvent.change(screen.getByLabelText(authCopy.passwordLabel), { target: { value: "correct-horse-1" } });
    fireEvent.change(screen.getByLabelText(authCopy.confirmPasswordLabel), { target: { value: confirm } });
  }

  async function switches(props: Props, container: HTMLElement, rerender: (ui: React.ReactElement) => void, en: string, ruText: string) {
    expect(errorBox(container)).toBe(en);
    const input = container.querySelector("#email");
    const value = (input as HTMLInputElement | null)?.value;
    rerender(<AuthScreen {...inRu(props)} />);
    expect(errorBox(container)).toBe(ruText);
    expect(container.querySelector("#email"), "the same input: not remounted").toBe(input);
    expect((container.querySelector("#email") as HTMLInputElement).value).toBe(value);
  }

  it("a mismatch", async () => {
    const props = en({});
    const { container, rerender } = render(<AuthScreen {...props} />);
    fillSignup("correct-horse-2");
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.submit(container.querySelector("form")!);
    await switches(props, container, rerender, authCopy.errors.passwordsMismatch, "Пароли не совпадают");
  });

  it("the consent", async () => {
    const props = en({});
    const { container, rerender } = render(<AuthScreen {...props} />);
    fillSignup("correct-horse-1");
    fireEvent.submit(container.querySelector("form")!);
    await switches(props, container, rerender, authCopy.errors.consentRequired, "Подтвердите, что вам есть 13 лет и вы принимаете условия.");
  });

  it('initialError="recovery_expired"', async () => {
    const props = en({ initialMode: "login", initialError: "recovery_expired" });
    const { container, rerender } = render(<AuthScreen {...props} />);
    await switches(
      props, container, rerender,
      "Your password reset link is invalid or has expired. Please request a new one via “Forgot password?”.",
      "Ссылка для сброса пароля недействительна или устарела. Запросите новую через „Забыли пароль?“.",
    );
  });

  it("Supabase's invalid_credentials", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { code: "invalid_credentials", message: "Invalid login credentials" } });
    const props = en({ initialMode: "login" });
    const { container, rerender } = render(<AuthScreen {...props} />);
    fireEvent.change(screen.getByLabelText(authCopy.emailLabel), { target: { value: "ann@example.com" } });
    fireEvent.change(screen.getByLabelText(authCopy.passwordLabel), { target: { value: "wrong" } });
    fireEvent.submit(container.querySelector("form")!);
    await waitFor(() => expect(errorBox(container)).toBe("Invalid login credentials"));
    await switches(props, container, rerender, "Invalid login credentials", "Неверный email или пароль.");
  });
});

describe("the copy itself", () => {
  it("English is authCopy.ts by default, so a screen given none reads as before", () => {
    const { container } = render(<AuthScreen initialMode="login" redirectTo="/" />);
    expect(container.textContent).toContain("Welcome back");
    expect(container.querySelector("[lang=en]")).not.toBeNull();
  });

  it("the Russian twin has every key", () => {
    const keys = (o: object): string[] =>
      Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v).map((s) => `${k}.${s}`) : [k]));
    const supabaseless = (c: AuthCopy) => ({ ...c, supabaseErrors: {} });
    expect(keys(supabaseless(authCopyRu)).sort()).toEqual(keys(supabaseless(authCopy)).sort());
  });
});
