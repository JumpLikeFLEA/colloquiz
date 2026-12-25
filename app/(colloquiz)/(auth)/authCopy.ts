/**
 * The sign-in, sign-up and reset screens' strings (docs/decisions/0365). English, moved verbatim
 * from AuthScreen and ResetPasswordScreen, which import this as their default; so the Colloquiz
 * entry and Studio's sign-in read exactly what they read before. The Russian twin is
 * `authCopyRu.ts`, imported only by `floydAuthProps.tsx` (the login and reset-password pages'
 * server helper; /signup is the login route, rewritten) and handed down as a prop on the Floyd
 * entry (the 0364 D4 pattern), so no client chunk carries a Russian string.
 *
 * Plain JSON, no functions: it travels in the server render. A line with a link or the email in it
 * is a `{slot}` template drawn by `authTemplate.tsx`'s `templateNodes`.
 */

/** An error the screens raise themselves, or a `?error=` the login page accepts. Kept by name in
 * state, so an error already on screen re-renders in the new language after a switch. */
export type AuthErrorKey = "passwordsMismatch" | "consentRequired" | "generic" | "confirm_expired" | "oauth" | "recovery_expired";

/** The `?error=` values /login shows; anything else shows nothing. */
export const LOGIN_QUERY_ERRORS = ["confirm_expired", "oauth", "recovery_expired"] as const;
export type LoginQueryError = (typeof LOGIN_QUERY_ERRORS)[number];

export type AuthCopy = {
  loginHeading: string;
  loginSub: string;
  registerHeading: string;
  registerSub: string;
  forgotHeading: string;
  forgotSub: string;
  oauthTelegram: string;
  oauthGoogle: string;
  /** `{terms}` and `{privacy}` are links. */
  oauthConsent: string;
  oauthTermsLink: string;
  oauthPrivacyLink: string;
  orDivider: string;
  nameLabel: string;
  namePlaceholder: string;
  emailLabel: string;
  emailPlaceholder: string;
  cityLabel: string;
  cityPlaceholder: string;
  passwordLabel: string;
  confirmPasswordLabel: string;
  /** The sign-up tick; `{terms}` and `{privacy}` are links. */
  consent: string;
  termsLink: string;
  privacyLink: string;
  forgotLink: string;
  loginSubmit: string;
  loginSubmitting: string;
  registerSubmit: string;
  registerSubmitting: string;
  forgotSubmit: string;
  forgotSubmitting: string;
  /** Ends with its own space, before the button. */
  noAccount: string;
  toRegister: string;
  /** Ends with its own space, before the button. */
  haveAccount: string;
  toLogin: string;
  rememberPassword: string;
  backToSignIn: string;
  footnote: string;
  checkEmailTitle: string;
  /** `{email}` is the address, in its own span. */
  checkEmailForgot: string;
  checkEmailRegister: string;
  wrongEmail: string;
  tryAgain: string;
  errors: Record<AuthErrorKey, string>;
  /** Supabase's error codes this language words itself; any other code shows Supabase's text. */
  supabaseErrors: Partial<Record<string, string>>;
  reset: {
    expiredHeading: string;
    expiredSub: string;
    formHeading: string;
    formSub: string;
    newPasswordLabel: string;
    confirmPasswordLabel: string;
    submit: string;
    submitting: string;
  };
};

export const authCopy: AuthCopy = {
  loginHeading: "Welcome back",
  loginSub: "Sign in to continue your learning journey",
  registerHeading: "Create account",
  registerSub: "Start mastering new subjects today",
  forgotHeading: "Reset password",
  forgotSub: "Enter your email and we'll send you a reset link",
  oauthTelegram: "Continue with Telegram",
  oauthGoogle: "Google",
  oauthConsent: "Signing up with Telegram or Google also confirms you are 13 or over and accept our {terms} and {privacy}.",
  oauthTermsLink: "Terms",
  oauthPrivacyLink: "Privacy Policy",
  orDivider: "or",
  nameLabel: "Full Name",
  namePlaceholder: "Alex Johnson",
  emailLabel: "Email",
  emailPlaceholder: "you@example.com",
  cityLabel: "City",
  cityPlaceholder: "New York",
  passwordLabel: "Password",
  confirmPasswordLabel: "Confirm Password",
  consent: "I am 13 or over and agree to the {terms} and {privacy}.",
  termsLink: "Terms of Service",
  privacyLink: "Privacy Policy",
  forgotLink: "Forgot password?",
  loginSubmit: "Sign In",
  loginSubmitting: "Signing in…",
  registerSubmit: "Create Account",
  registerSubmitting: "Creating account…",
  forgotSubmit: "Send reset link",
  forgotSubmitting: "Sending…",
  noAccount: "Don't have an account? ",
  toRegister: "Sign up",
  haveAccount: "Already have an account? ",
  toLogin: "Sign in",
  rememberPassword: "Remember your password?",
  backToSignIn: "Back to sign in",
  footnote: "Sign in to save your progress and pick up where you left off.",
  checkEmailTitle: "Check your email",
  checkEmailForgot: "We sent a password reset link to {email}. Click it to choose a new password.",
  checkEmailRegister: "We sent a confirmation link to {email}. Click it to activate your account.",
  wrongEmail: "Wrong email?",
  tryAgain: "Try again",
  errors: {
    passwordsMismatch: "Passwords do not match",
    consentRequired: "Please confirm you are 13 or over and accept the Terms and Privacy Policy.",
    generic: "Something went wrong. Please try again.",
    confirm_expired:
      "Your confirmation link is invalid or has expired. Please sign in, or sign up again to receive a new link.",
    oauth: "Social sign-in failed. Please try again.",
    recovery_expired: "Your password reset link is invalid or has expired. Please request a new one via “Forgot password?”.",
  },
  // English shows Supabase's own text for every code, as it always has.
  supabaseErrors: {},
  reset: {
    expiredHeading: "Link expired",
    expiredSub: "This password reset link is no longer valid.",
    formHeading: "Set a new password",
    formSub: "Choose a new password for your account",
    newPasswordLabel: "New Password",
    confirmPasswordLabel: "Confirm Password",
    submit: "Update password",
    submitting: "Updating…",
  },
};
