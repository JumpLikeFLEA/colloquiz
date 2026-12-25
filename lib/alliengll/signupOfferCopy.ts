/**
 * The registration offer's strings (ANON-004), in English; the Russian is ./signupOfferCopyRu.ts,
 * sent by the lesson page to a visitor when the saved choice is Russian (docs/decisions/0364).
 * Its own module, out of copy.ts: only RegistrationOffer imports it, and that loads as its own
 * chunk once a lesson is completed, so none of it is in a lesson's first load (0364 "Budget").
 */
export const signupOfferCopy = {
  title: "Save your progress",
  body: "Sign up so your results aren’t lost.",
  cta: "Sign up",
  signIn: "Already have an account? Sign in",
  dismiss: "Not now",
  emailLabel: "Email",
  passwordLabel: "Password",
  submit: "Create account",
  submitting: "Creating account…",
  orDivider: "or",
  oauthGoogle: "Google",
  oauthTelegram: "Continue with Telegram",
  // ANON-012: Telegram is hidden here too until a device pass proves it
  // (docs/decisions/0098 Decision 1), so this names all three.
  inAppBrowserNotice:
    "Telegram and Google sign-in aren’t offered in the Instagram or Telegram in-app browser. Sign up with email, or open this page in your regular browser.",
  // The Colloquiz sign-up form's existing consent wording
  // (app/(colloquiz)/(auth)/AuthScreen.tsx), not new legal copy. `{terms}`
  // and `{privacy}` are the two links.
  consent: "I am 13 or over and agree to the {terms} and {privacy}",
  termsLink: "Terms of Service",
  privacyLink: "Privacy Policy",
  consentRequired: "Confirm that you are 13 or over and agree to the terms.",
  checkEmailTitle: "Check your email",
  checkEmailBody: "We sent you a confirmation link. Open it to finish signing up.",
  genericError: "Something went wrong. Please try again.",
} as const;
