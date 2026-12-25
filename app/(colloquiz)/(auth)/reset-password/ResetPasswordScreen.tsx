"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Lock, ArrowRight } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { authErrorText, type AuthErrorState } from "@/lib/authErrorText";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { PAPER_PANEL_CLASS } from "@/app/(english)/surfaceClasses";
import { Field } from "../AuthScreen";
import { PAPER_AUTH_CARD_CLASS, PAPER_PRIMARY_BUTTON_CLASS, PaperAuthFrame, PaperHeading } from "../PaperAuthFrame";
import { authCopy, type AuthCopy, type AuthErrorKey } from "../authCopy";

interface ResetPasswordScreenProps {
  // Whether ANY session exists server-side at page load — not recovery-
  // specific (Supabase gives no way to tell a recovery session from an
  // ordinary one). A signed-in user who wanders onto this URL sees the same
  // form a recovery visit does; that's an existing gap (changing a password
  // this way needs no reauthentication), not something this card fixes —
  // see the proposed follow-up card in this issue's closing comment.
  hasSession: boolean;
  /**
   * docs/decisions/0365: this page always draws the Floyd frame (0222 D1), so it always follows
   * the saved EN/RU choice and carries the page's `LanguageToggle`. The page hands the Russian
   * copy for "ru"; English is the default.
   */
  lang?: SurfaceLang;
  copy?: AuthCopy;
  toggle?: React.ReactNode;
}

export function ResetPasswordScreen({ hasSession, lang = "en", copy = authCopy, toggle }: ResetPasswordScreenProps) {
  const c = copy;
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  // By name, not by text (0365), so a switch re-renders it in the new language.
  const [error, setError] = useState<AuthErrorState<AuthErrorKey> | null>(null);
  const [loading, setLoading] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(!hasSession);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError({ key: "passwordsMismatch" });
      return;
    }

    setLoading(true);
    const supabase = createClient();

    try {
      const { error } = await supabase.auth.updateUser({ password });

      if (error) {
        // A session that looked live at page load can still be gone by
        // submit time (used elsewhere, expired, cookie cleared) — same
        // expired view either way, not a generic error message.
        if (error.name === "AuthSessionMissingError") {
          setSessionExpired(true);
        } else {
          setError({ code: error.code, text: error.message });
        }
        setLoading(false);
        return;
      }

      // Signed in now, so the same rule as a password sign-in decides: /my or
      // /studio (docs/decisions/0308). A route handler, hence a full navigation.
      window.location.assign("/auth/after-sign-in?next=/");
    } catch {
      setError({ key: "generic" });
      setLoading(false);
    }
  }

  return (
    <PaperAuthFrame lang={lang} toggle={toggle}>
      <motion.div
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: -20 }}
        transition={{ duration: 0.25 }}
        className={`${PAPER_PANEL_CLASS} ${PAPER_AUTH_CARD_CLASS}`}
      >
        {sessionExpired ? (
          <>
            <div>
              <PaperHeading text={c.reset.expiredHeading} />
              <p className="text-muted-foreground mt-1.5 text-sm">
                {c.reset.expiredSub}
              </p>
            </div>

            <p className="text-xs text-destructive-text bg-destructive-subtle border border-destructive-border rounded-lg px-3 py-2">
              {c.errors.recovery_expired}
            </p>

            {/* `next=/` keeps the sign-in screen in the paper look (VIS-006):
                it is where a sign-in without `next` already lands. */}
            <Link href="/login?error=recovery_expired&next=/" className={PAPER_PRIMARY_BUTTON_CLASS}>
              <span>{c.backToSignIn}</span>
              <ArrowRight size={16} />
            </Link>
          </>
        ) : (
          <>
            <div>
              <PaperHeading text={c.reset.formHeading} />
              <p className="text-muted-foreground mt-1.5 text-sm">
                {c.reset.formSub}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="contents">
            <div className="flex flex-col gap-4">
              <Field paper label={c.reset.newPasswordLabel} type="password" placeholder="••••••••" icon={<Lock size={16} />}
                id="password" name="password" required minLength={8} autoComplete="new-password"
                value={password} onChange={setPassword} />
              <Field paper label={c.reset.confirmPasswordLabel} type="password" placeholder="••••••••" icon={<Lock size={16} />}
                id="confirmPassword" name="confirmPassword" required autoComplete="new-password"
                value={confirmPassword} onChange={setConfirmPassword} />
            </div>

            {error && (
              <p className="text-xs text-destructive-text bg-destructive-subtle border border-destructive-border rounded-lg px-3 py-2">
                {authErrorText(error, c)}
              </p>
            )}

            <button type="submit" disabled={loading} className={PAPER_PRIMARY_BUTTON_CLASS}>
              <span>{loading ? c.reset.submitting : c.reset.submit}</span>
              <ArrowRight size={16} />
            </button>
            </form>
          </>
        )}
      </motion.div>
    </PaperAuthFrame>
  );
}
