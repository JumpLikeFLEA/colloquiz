import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { authCopy } from "../authCopy";
import { authCopyRu } from "../authCopyRu";
import { ResetPasswordScreen } from "./ResetPasswordScreen";

/**
 * docs/decisions/0365 — /reset-password follows the saved language (it always draws the Floyd
 * frame): both states in Russian, the frame's lang on <html> while mounted, and an error kept by
 * name across a re-render.
 */

const updateUser = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth: { updateUser } }) }));
vi.mock("@/app/displayFonts", () => ({
  unbounded: { variable: "font-unbounded-test", className: "", style: {} },
  caveat: { variable: "font-caveat-test", className: "", style: {} },
}));
vi.mock("@/app/bodyFont", () => ({ bodyFont: { variable: "font-montserrat-test", className: "", style: {} } }));

afterEach(() => {
  cleanup();
  updateUser.mockReset();
});

const R = authCopyRu.reset;

describe("ResetPasswordScreen in Russian", () => {
  it("expired: the heading, the line, the recovery message and «Вернуться ко входу» to the same URL", () => {
    const { container } = render(<ResetPasswordScreen hasSession={false} lang="ru" copy={authCopyRu} />);
    expect(container.textContent).toContain(R.expiredHeading);
    expect(container.textContent).toContain(R.expiredSub);
    expect(container.textContent).toContain(authCopyRu.errors.recovery_expired);
    const back = screen.getByRole("link", { name: authCopyRu.backToSignIn });
    expect(back.getAttribute("href")).toBe("/login?error=recovery_expired&next=/");
    for (const en of [authCopy.reset.expiredHeading, authCopy.reset.expiredSub, authCopy.errors.recovery_expired, authCopy.backToSignIn]) {
      expect(container.textContent).not.toContain(en);
    }
  });

  it("with a session: the form's heading, labels and button", () => {
    const { container } = render(<ResetPasswordScreen hasSession lang="ru" copy={authCopyRu} />);
    for (const s of [R.formHeading, R.formSub, R.newPasswordLabel, R.confirmPasswordLabel, R.submit]) expect(container.textContent).toContain(s);
    for (const s of [authCopy.reset.formHeading, authCopy.reset.formSub, authCopy.reset.newPasswordLabel, authCopy.reset.submit]) {
      expect(container.textContent).not.toContain(s);
    }
  });

  it("sets <html lang> while mounted and puts the old value back", () => {
    document.documentElement.lang = "en";
    const { unmount, rerender } = render(<ResetPasswordScreen hasSession lang="ru" copy={authCopyRu} />);
    expect(document.documentElement.lang).toBe("ru");
    rerender(<ResetPasswordScreen hasSession lang="en" />);
    expect(document.documentElement.lang).toBe("en");
    rerender(<ResetPasswordScreen hasSession lang="ru" copy={authCopyRu} />);
    expect(document.documentElement.lang).toBe("ru");
    unmount();
    expect(document.documentElement.lang).toBe("en");
  });

  it("an error shown in English reads in Russian after the re-render, typed values kept", async () => {
    updateUser.mockResolvedValue({ error: { name: "AuthApiError", code: "same_password", message: "New password should be different from the old password." } });
    const { container, rerender } = render(<ResetPasswordScreen hasSession />);
    fireEvent.change(screen.getByLabelText(authCopy.reset.newPasswordLabel), { target: { value: "same-password-1" } });
    fireEvent.change(screen.getByLabelText(authCopy.reset.confirmPasswordLabel), { target: { value: "same-password-1" } });
    fireEvent.submit(container.querySelector("form")!);
    const box = () => container.querySelector("form p.bg-destructive-subtle")?.textContent;
    await waitFor(() => expect(box()).toBe("New password should be different from the old password."));
    rerender(<ResetPasswordScreen hasSession lang="ru" copy={authCopyRu} />);
    expect(box()).toBe("Новый пароль должен отличаться от старого.");
    expect((screen.getByLabelText(R.newPasswordLabel) as HTMLInputElement).value).toBe("same-password-1");
  });
});
