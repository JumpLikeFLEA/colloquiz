// Shown on /login?error=recovery_expired and inline on /reset-password
// (SHELL-015), so both read the same copy. It lives here, not in login/page.tsx:
// a page may export only what Next allows, and the webpack dev server's type
// check rejects any other export (docs/decisions/0285, "Found on the way").
export const RECOVERY_EXPIRED_MESSAGE =
  "Your password reset link is invalid or has expired. Please request a new one via “Forgot password?”.";
