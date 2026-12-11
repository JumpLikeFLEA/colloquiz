/**
 * The landing for someone who is signed in (docs/decisions/0308). `/` sends a
 * signed-in person to their own place (lib/postSignInDest.ts), so a link that
 * means "the public page" carries this view: Studio's "View site", and the
 * English error page's "Home", where a plain `/` would lead a signed-in
 * learner straight back to a `/my` that had just failed.
 *
 * Its own module: app/(english)/error.tsx ships with every English page.
 */
export const LANDING_VIEW = "landing";
export const LANDING_VIEW_HREF = `/?view=${LANDING_VIEW}`;
