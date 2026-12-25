"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Eye, EyeOff, GraduationCap, Calculator, Atom, Globe,
  Code, Leaf, Landmark, Mail, Lock, User, MapPin,
  FlaskConical, Brain, ArrowRight
} from "lucide-react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { GoogleIcon, TelegramIcon } from "@/app/components/ProviderIcons";
import { authDest, isEnglishSurfaceEntry, oauthCallbackUrl, oauthQueryParams, signupEmailRedirectTo, type OAuthProvider } from "@/lib/authRedirect";
import { postSignInDest, signInDestDependsOnRole } from "@/lib/postSignInDest";
import { getCurrentFunnelSource } from "@/lib/funnelSource";
import { authErrorText, type AuthErrorState } from "@/lib/authErrorText";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { PAPER_LINK_CLASS, PAPER_LINK_INLINE_CLASS, PAPER_PANEL_CLASS } from "@/app/(english)/surfaceClasses";
import {
  PAPER_AUTH_CARD_CLASS, PAPER_OAUTH_BUTTON_CLASS, PAPER_PRIMARY_BUTTON_CLASS,
  PaperAuthFrame, PaperHeading, PaperMailSticker,
} from "./PaperAuthFrame";
import { authCopy, type AuthCopy, type AuthErrorKey, type LoginQueryError } from "./authCopy";
import { templateNodes } from "./authTemplate";

// ─── Shared primitives ────────────────────────────────────────────────────────

interface FieldProps {
  label: string;
  type?: string;
  placeholder: string;
  icon: React.ReactNode;
  dark?: boolean;
  // VIS-006: the paper look of the English sign-in screens. Off by default.
  paper?: boolean;
  value: string;
  onChange: (v: string) => void;
  id?: string;
  name?: string;
  required?: boolean;
  minLength?: number;
  autoComplete?: string;
}

export function Field({ label, type = "text", placeholder, icon, dark, paper, value, onChange, id, name, required, minLength, autoComplete }: FieldProps) {
  const [show, setShow] = useState(false);
  const isPassword = type === "password";
  const inputType = isPassword ? (show ? "text" : "password") : type;

  const baseInput = paper
    ? "paper-input"
    : dark
    ? "bg-white/10 border-white/15 text-white placeholder:text-white/40 focus:border-white/40 focus:bg-white/15"
    : "bg-card border-border text-foreground placeholder:text-muted-foreground focus:border-brand";

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={`text-sm font-medium ${dark && !paper ? "text-white/80" : "text-foreground"}`}>{label}</label>
      <div className="relative">
        <span className={`absolute left-3.5 top-1/2 -translate-y-1/2 ${dark ? "text-white/40" : "text-muted-foreground"}`}>
          {icon}
        </span>
        <input
          type={inputType}
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder={placeholder}
          id={id}
          name={name}
          required={required}
          minLength={minLength}
          autoComplete={autoComplete}
          className={`w-full pl-10 ${isPassword ? "pr-10" : "pr-4"} py-3 rounded-xl ${paper ? "placeholder:text-muted-foreground" : `border transition-all outline-none focus:ring-2 ${dark ? "focus:ring-white/20" : "focus:ring-brand/20"}`} ${baseInput}`}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShow(v => !v)}
            className={`absolute right-3.5 top-1/2 -translate-y-1/2 cursor-pointer ${dark ? "text-white/40 hover:text-white/70" : "text-muted-foreground hover:text-foreground"} transition-colors`}
          >
            {show ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        )}
      </div>
    </div>
  );
}

interface AuthFormState {
  email: string; password: string; name: string;
  confirmPassword: string; city: string;
}

// ─── Variant 1 · ACADEMIA SPLIT ───────────────────────────────────────────────
// Indigo gradient left panel with floating subject cards; clean white form right

const FLOAT_SUBJECTS = [
  { icon: Calculator, label: "Mathematics", top: "10%", left: "6%", delay: 0 },
  { icon: Atom,       label: "Physics",     top: "18%", right: "4%", delay: 0.4 },
  { icon: Globe,      label: "Geography",   top: "42%", left: "2%", delay: 0.8 },
  { icon: Code,       label: "CS",          top: "50%", right: "6%", delay: 1.2 },
  { icon: Leaf,       label: "Biology",     bottom: "22%", left: "8%", delay: 1.6 },
  { icon: FlaskConical, label: "Chemistry", bottom: "18%", right: "3%", delay: 2.0 },
  { icon: Landmark,   label: "History",     bottom: "6%", left: "30%", delay: 2.4 },
  { icon: Brain,      label: "Psychology",  top: "6%", left: "40%", delay: 2.8 },
];

export function AuthLeftPanel() {
  return (
    // These gradient stops stay hardcoded on purpose. The panel is decorative and
    // already dark, it carries white text and a white dot grid, and it reads
    // correctly against either form background — so it is the one brand surface
    // that does not need to flip with the theme. Tokenising it would only add a
    // dark-mode value nobody can tell apart from this one.
    <div className="hidden lg:flex w-[40%] shrink-0 relative overflow-hidden flex-col items-center justify-center bg-gradient-to-br from-brand-deep via-brand to-brand-accent">
      {/* Dot grid */}
      <svg className="absolute inset-0 w-full h-full opacity-[0.07]" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="dots1" x="0" y="0" width="28" height="28" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.5" fill="white" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#dots1)" />
      </svg>

      {/* Glow orb */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-white/10 rounded-full blur-3xl" />

      {/* Floating subject cards */}
      {FLOAT_SUBJECTS.map((s, i) => {
        const Icon = s.icon;
        const pos: React.CSSProperties = {
          position: "absolute",
          top: s.top,
          bottom: s.bottom,
          left: s.left,
          right: s.right,
        };
        return (
          <motion.div
            key={s.label}
            style={pos}
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1, y: [0, -10, 0] }}
            transition={{
              opacity: { delay: s.delay, duration: 0.4 },
              scale:   { delay: s.delay, duration: 0.4 },
              y:       { delay: s.delay, duration: 3 + i * 0.3, repeat: Infinity, ease: "easeInOut" },
            }}
            className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-white/15 backdrop-blur-sm border border-white/20 shadow-lg"
          >
            <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-white/20">
              <Icon size={14} className="text-white" />
            </div>
            <span className="text-white/90 text-xs font-medium">{s.label}</span>
          </motion.div>
        );
      })}

      {/* Center content */}
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="relative z-10 flex flex-col items-center text-center gap-6 px-12"
      >
        <div className="flex items-center justify-center w-16 h-16 rounded-2xl bg-white/20 backdrop-blur border border-white/30 shadow-xl">
          <GraduationCap size={32} className="text-white" />
        </div>
        <div>
          <h2 className="text-3xl text-white leading-tight">Your advertisement<br />won&apos;t be here</h2>
          <p className="text-white/60 mt-3 text-sm leading-relaxed">However, you can try out<br />some quizzes.</p>
        </div>

      </motion.div>

      {/* Bottom rating */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.8 }}
        className="absolute bottom-8 left-0 right-0 flex justify-center"
      >

      </motion.div>
    </div>
  );
}

interface AuthScreenProps {
  initialMode: "login" | "register";
  /** A `?error=` the login page accepted, by name (docs/decisions/0365). */
  initialError?: LoginQueryError | null;
  /** Already in the screen's language: the page words it (lib/loginNotice.ts). */
  initialNotice?: string | null;
  redirectTo?: string;
  /**
   * docs/decisions/0365, the Floyd entry only: the saved EN/RU choice, the strings for it (the
   * page hands the Russian copy for "ru"; English is the default) and the page's `LanguageToggle`.
   * The Colloquiz entry gets none of them and stays English.
   */
  lang?: SurfaceLang;
  copy?: AuthCopy;
  toggle?: React.ReactNode;
}

const EMPTY_FORM: AuthFormState = { email: "", password: "", name: "", confirmPassword: "", city: "" };

/** /login or /signup, with `next` kept when there is one: the toggle's and "Back to sign in"'s URL. */
function authUrl(mode: "login" | "register", redirectTo: string | undefined): string {
  const query = redirectTo ? `?${new URLSearchParams({ next: redirectTo }).toString()}` : "";
  return `${mode === "login" ? "/login" : "/signup"}${query}`;
}

/** Supabase's error, kept by its code so the copy can word it. */
function supabaseError(error: { code?: string; message: string }): AuthErrorState<AuthErrorKey> {
  return { code: error.code, text: error.message };
}

export function AuthScreen({ initialMode, initialError, initialNotice, redirectTo, lang = "en", copy = authCopy, toggle }: AuthScreenProps) {
  const c = copy;
  const router = useRouter();
  // Where to land after auth. Kept relative + single-slash to prevent open redirects.
  const dest = authDest(redirectTo);
  // ANON-014 (docs/decisions/0085) — reached from the English surface (the
  // landing header's "Log in" passes next=/), so a signup here is attributed
  // like RegistrationOffer's. A Colloquiz entry never reads the funnel source.
  const englishEntry = isEnglishSurfaceEntry(redirectTo);
  const funnelSource = () => (englishEntry ? getCurrentFunnelSource() : null);
  const [mode, setMode] = useState<"login" | "register" | "forgot">(initialMode);
  const [form, setForm] = useState<AuthFormState>(EMPTY_FORM);
  // By name, not by text (0365), so a switch re-renders it in the new language.
  const [error, setError] = useState<AuthErrorState<AuthErrorKey> | null>(initialError ? { key: initialError } : null);
  const [loading, setLoading] = useState(false);
  const [emailSent, setEmailSent] = useState<string | null>(null);
  const [oauthLoading, setOauthLoading] = useState<OAuthProvider | null>(null);
  // Clickwrap consent for the email/password sign-up path (13+ + Terms/Privacy).
  const [agreed, setAgreed] = useState(false);

  // Back from the provider's page can restore this screen from the browser's
  // back/forward cache with the in-flight state it had when it was left, so every
  // sign-in button stays disabled until a reload. A restored page fires `pageshow`
  // with `persisted`; clear the state then.
  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      setLoading(false);
      setOauthLoading(null);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  const handleToggle = () => {
    const next = mode === "login" ? "register" : "login";
    setMode(next);
    setForm(EMPTY_FORM);
    setAgreed(false);
    setError(null);
    // Keep `next` in the URL so a reload doesn't lose the destination (and,
    // for an English entry, the attribution).
    window.history.replaceState(null, "", authUrl(next, redirectTo));
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (mode === "register" && form.password !== form.confirmPassword) {
      setError({ key: "passwordsMismatch" });
      return;
    }

    if (mode === "register" && !agreed) {
      setError({ key: "consentRequired" });
      return;
    }

    setLoading(true);
    const supabase = createClient();

    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(form.email, {
          redirectTo: `${window.location.origin}/auth/confirm?next=/reset-password`,
        });

        if (error) {
          setError(supabaseError(error));
          setLoading(false);
          return;
        }

        // Success is also returned for unknown emails (no enumeration), so
        // the "Check your email" view shows regardless — same as signup.
        setEmailSent(form.email);
        setLoading(false);
        return;
      }

      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({
          email: form.email,
          password: form.password,
        });

        if (error) {
          setError(supabaseError(error));
          setLoading(false);
          return;
        }
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: form.email,
          password: form.password,
          options: {
            data: { full_name: form.name, city: form.city },
            emailRedirectTo: signupEmailRedirectTo(window.location.origin, dest, funnelSource()),
          },
        });

        if (error) {
          setError(supabaseError(error));
          setLoading(false);
          return;
        }

        if (!data.session) {
          // Email confirmation required. This branch also covers signUp with an
          // already-registered email (Supabase returns a stub user with empty
          // identities and no error) — same screen on purpose, to avoid
          // revealing which emails have accounts.
          setEmailSent(form.email);
          setLoading(false);
          return;
        }
      }

      // SHELL-021 (docs/decisions/0109 Decision 4): an editor signing in
      // with no deeper `next` lands on /studio, a learner on / (0353), which sends one with a course on to /my (0308). Only
      // the server can tell them apart, so that one case takes a full
      // navigation through /auth/after-sign-in (app/auth/after-sign-in/
      // route.ts); a deeper `next`, and a new signup (who holds no grant yet,
      // so is a learner), go straight there.
      if (mode === "login" && signInDestDependsOnRole(dest)) {
        window.location.assign(`/auth/after-sign-in?${new URLSearchParams({ next: dest }).toString()}`);
        return;
      }
      router.push(postSignInDest(dest, false));
      router.refresh();
    } catch {
      setError({ key: "generic" });
      setLoading(false);
    }
  }

  async function handleOAuthLogin(provider: OAuthProvider) {
    setError(null);
    setOauthLoading(provider);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: oauthCallbackUrl(window.location.origin, dest, funnelSource()),
        queryParams: oauthQueryParams(provider),
      },
    });
    // On success the browser navigates away; only failures land here.
    if (error) {
      setError(supabaseError(error));
      setOauthLoading(null);
    }
  }

  // VIS-006 (docs/decisions/0222): an English entry takes the landing's paper
  // look. Everything above (state, handlers, redirects) is shared; the two
  // looks differ only in the classes below and in the wrapper they render in.
  const paper = englishEntry;
  const primaryButton = paper
    ? PAPER_PRIMARY_BUTTON_CLASS
    : "flex items-center justify-center gap-2 w-full py-3.5 rounded-xl bg-brand hover:bg-brand-hover text-white transition-colors cursor-pointer shadow-lg shadow-brand/25 disabled:opacity-60 disabled:cursor-not-allowed";
  const oauthButton = paper
    ? PAPER_OAUTH_BUTTON_CLASS
    : "flex items-center justify-center gap-2 w-full py-3 rounded-xl border border-border bg-card hover:bg-accent transition-colors cursor-pointer shadow-sm disabled:opacity-60 disabled:cursor-not-allowed";
  const forgotButton = paper
    ? `${PAPER_LINK_CLASS} cursor-pointer self-end -mt-2`
    : "text-sm text-brand-text hover:underline self-end -mt-2 cursor-pointer";
  const textButton = paper
    ? `${PAPER_LINK_INLINE_CLASS} cursor-pointer`
    : "text-brand-text font-medium hover:underline cursor-pointer";
  const legalLink = paper ? PAPER_LINK_INLINE_CLASS : "text-brand-text font-medium hover:underline";
  const dividerLine = paper ? "flex-1 border-t-2 border-dashed border-ink/40" : "flex-1 h-px bg-border";
  const heading = (text: string) =>
    paper ? <PaperHeading text={text} /> : <h1 className="text-foreground">{text}</h1>;
  const errorText = error ? authErrorText(error, c) : null;
  const email = <span className="font-medium text-foreground">{emailSent}</span>;

  const content = emailSent ? (
    <>
      {paper ? (
        <PaperMailSticker />
      ) : (
        /* Decorative gradient chip, exempt for the same reason as the logo. */
        <div className="flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-brand to-brand-accent">
          <Mail size={28} className="text-white" />
        </div>
      )}

      <div>
        {heading(c.checkEmailTitle)}
        <p className="text-muted-foreground mt-1.5 text-sm">
          {templateNodes(mode === "forgot" ? c.checkEmailForgot : c.checkEmailRegister, { email })}
        </p>
      </div>

      <button
        type="button"
        onClick={() => {
          setEmailSent(null);
          setMode("login");
          setForm(EMPTY_FORM);
          setError(null);
          // `next` kept, as the toggle keeps it (0365): on the Floyd entry a later
          // switch keeps the paper look. A bare Colloquiz /login stays /login.
          window.history.replaceState(null, "", authUrl("login", redirectTo));
        }}
        className={primaryButton}
      >
        <span>{c.backToSignIn}</span>
      </button>

      <p className="text-center text-sm text-muted-foreground">
        {c.wrongEmail}{" "}
        <button type="button" onClick={() => setEmailSent(null)} className={textButton}>
          {c.tryAgain}
        </button>
      </p>
    </>
  ) : (
    <>
      <div>
        {heading(mode === "login" ? c.loginHeading : mode === "register" ? c.registerHeading : c.forgotHeading)}
        <p className="text-muted-foreground mt-1.5 text-sm">
          {mode === "login" ? c.loginSub : mode === "register" ? c.registerSub : c.forgotSub}
        </p>
      </div>

      {mode !== "forgot" && (
        <>
          {/* Social sign-in. Telegram gets its own full-width row on top
              (ANON-012, docs/decisions/0139), Google the full-width row under it. */}
          <div className="flex flex-col gap-3">
            <button type="button" onClick={() => handleOAuthLogin("custom:telegram")} disabled={loading || oauthLoading !== null} className={oauthButton}>
              <TelegramIcon size={18} />
              <span className="text-sm font-medium text-foreground">{c.oauthTelegram}</span>
            </button>
            <button type="button" onClick={() => handleOAuthLogin("google")} disabled={loading || oauthLoading !== null} className={oauthButton}>
              <GoogleIcon size={18} />
              <span className="text-sm font-medium text-foreground">{c.oauthGoogle}</span>
            </button>
          </div>

          {mode === "register" && (
            <p className="text-xs text-muted-foreground text-center">
              {templateNodes(c.oauthConsent, {
                terms: <Link href="/terms" target="_blank" rel="noreferrer" className={paper ? legalLink : "text-brand-text hover:underline"}>{c.oauthTermsLink}</Link>,
                privacy: <Link href="/privacy" target="_blank" rel="noreferrer" className={paper ? legalLink : "text-brand-text hover:underline"}>{c.oauthPrivacyLink}</Link>,
              })}
            </p>
          )}

          <div className="flex items-center gap-3">
            <div className={dividerLine} />
            <span className="text-xs text-muted-foreground">{c.orDivider}</span>
            <div className={dividerLine} />
          </div>
        </>
      )}

      <form onSubmit={handleSubmit} className="contents">
      <div className="flex flex-col gap-4">
        <AnimatePresence initial={false}>
          {mode === "register" && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <Field paper={paper} label={c.nameLabel} placeholder={c.namePlaceholder} icon={<User size={16} />}
                id="name" name="name" required autoComplete="name"
                value={form.name} onChange={v => setForm(f => ({ ...f, name: v }))} />
            </motion.div>
          )}
        </AnimatePresence>
        <Field paper={paper} label={c.emailLabel} type="email" placeholder={c.emailPlaceholder} icon={<Mail size={16} />}
          id="email" name="email" required autoComplete="email"
          value={form.email} onChange={v => setForm(f => ({ ...f, email: v }))} />
        <AnimatePresence initial={false}>
          {mode === "register" && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <Field paper={paper} label={c.cityLabel} placeholder={c.cityPlaceholder} icon={<MapPin size={16} />}
                id="city" name="city" required autoComplete="address-level2"
                value={form.city} onChange={v => setForm(f => ({ ...f, city: v }))} />
            </motion.div>
          )}
        </AnimatePresence>
        <AnimatePresence initial={false}>
          {mode !== "forgot" && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <Field paper={paper} label={c.passwordLabel} type="password" placeholder="" icon={<Lock size={16} />}
                id="password" name="password" required
                minLength={mode === "register" ? 8 : undefined}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                value={form.password} onChange={v => setForm(f => ({ ...f, password: v }))} />
            </motion.div>
          )}
        </AnimatePresence>
        <AnimatePresence initial={false}>
          {mode === "register" && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <Field paper={paper} label={c.confirmPasswordLabel} type="password" placeholder="" icon={<Lock size={16} />}
                id="confirmPassword" name="confirmPassword" required autoComplete="new-password"
                value={form.confirmPassword} onChange={v => setForm(f => ({ ...f, confirmPassword: v }))} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence initial={false}>
        {mode === "register" && (
          <motion.label
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden flex items-start gap-2.5 text-sm text-muted-foreground cursor-pointer"
          >
            <input
              type="checkbox"
              checked={agreed}
              onChange={e => setAgreed(e.target.checked)}
              required
              className="mt-0.5 h-4 w-4 shrink-0 accent-brand cursor-pointer"
            />
            <span>
              {templateNodes(c.consent, {
                terms: <Link href="/terms" target="_blank" rel="noreferrer" className={legalLink}>{c.termsLink}</Link>,
                privacy: <Link href="/privacy" target="_blank" rel="noreferrer" className={legalLink}>{c.privacyLink}</Link>,
              })}
            </span>
          </motion.label>
        )}
      </AnimatePresence>

      {mode === "login" && (
        <button
          type="button"
          onClick={() => { setMode("forgot"); setError(null); }}
          className={forgotButton}
        >
          {c.forgotLink}
        </button>
      )}

      {initialNotice && !error && (
        <p className="text-xs text-success bg-success-subtle border border-success-border rounded-lg px-3 py-2">
          {initialNotice}
        </p>
      )}

      {errorText && (
        <p className="text-xs text-destructive-text bg-destructive-subtle border border-destructive-border rounded-lg px-3 py-2">
          {errorText}
        </p>
      )}

      <button type="submit" disabled={loading || oauthLoading !== null} className={primaryButton}>
        <span>
          {loading
            ? (mode === "login" ? c.loginSubmitting : mode === "register" ? c.registerSubmitting : c.forgotSubmitting)
            : (mode === "login" ? c.loginSubmit : mode === "register" ? c.registerSubmit : c.forgotSubmit)}
        </span>
        <ArrowRight size={16} />
      </button>
      </form>

      {mode === "forgot" ? (
        <p className="text-center text-sm text-muted-foreground">
          {c.rememberPassword}{" "}
          <button
            type="button"
            onClick={() => { setMode("login"); setError(null); }}
            className={textButton}
          >
            {c.backToSignIn}
          </button>
        </p>
      ) : (
        <p className="text-center text-sm text-muted-foreground">
          {mode === "login" ? c.noAccount : c.haveAccount}
          <button type="button" onClick={handleToggle} className={textButton}>
            {mode === "login" ? c.toRegister : c.toLogin}
          </button>
        </p>
      )}
    </>
  );

  if (paper) {
    return (
      <PaperAuthFrame
        lang={lang}
        toggle={toggle}
        footnote={
          !emailSent && mode !== "forgot" ? (
            <p className="mt-5 flex items-start gap-2 font-accent text-lg leading-tight text-foreground sm:text-xl">
              <Brain className="mt-0.5 size-5 flex-none text-brand-text" aria-hidden="true" />
              {c.footnote}
            </p>
          ) : null
        }
      >
        <motion.div
          key={emailSent ? "email-sent" : mode}
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.25 }}
          className={`${PAPER_PANEL_CLASS} ${PAPER_AUTH_CARD_CLASS}`}
        >
          {content}
        </motion.div>
      </PaperAuthFrame>
    );
  }

  return (
    <div className="flex h-full">
      {/* Left decorative panel */}
      <AuthLeftPanel />

      {/* Right form panel. Centred by the column's my-auto, not items-center:
          auto margins drop to 0 when the sign-up form is taller than the
          viewport, so its top stays reachable by scrolling (0139). */}
      <div className="flex-1 flex justify-center bg-background px-6 py-12 overflow-y-auto">
        <motion.div
          key={emailSent ? "email-sent" : mode}
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.25 }}
          className="w-full max-w-sm my-auto flex flex-col gap-7"
        >
          {/* Logo (mobile only) — same exemption as AuthLeftPanel above: a small
              decorative gradient chip carrying a white glyph, correct in either
              theme without a token. */}
          <div className="flex items-center gap-2 lg:hidden">
            <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-gradient-to-br from-brand to-brand-accent">
              <GraduationCap size={16} className="text-white" />
            </div>
            <span className="font-semibold text-foreground">Colloquiz</span>
          </div>

          {content}
        </motion.div>
      </div>
    </div>
  );
}
