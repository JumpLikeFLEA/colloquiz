import { LANDING_VIEW } from "./landingView";

/**
 * Where a signed-in person's `/` is: Studio for someone who can edit at least
 * one course (SHELL-021, docs/decisions/0109 Decision 4, 0117), the learner
 * home for everyone else (docs/decisions/0308). One rule for both moments:
 * right after a sign-in, and on a later visit while still signed in.
 *
 * "/" is also what an absent `next` becomes on every sign-in path, and what
 * the landing header's "Log in" sends (app/(english)/LandingHeader.tsx). Any
 * deeper `next` (a lesson, an invite, /app/...) wins.
 *
 * Exact match on "/": `/?source=…` is left alone here. The landing itself then
 * applies `landingRedirect`, which reads only `view`, so it ends in the same
 * place.
 *
 * Pure: the caller resolves `next` (authDest / safeNext) and `isEditor`
 * (lib/studioEditor.ts) and passes both in. Only for a request that HAS a
 * user: a signed-out one sent to /my would bounce to /login.
 */
export const STUDIO_HOME = "/studio";
export const LEARNER_HOME = "/my";

export function postSignInDest(next: string, isEditor: boolean): string {
  if (next !== "/") return next;
  return isEditor ? STUDIO_HOME : LEARNER_HOME;
}

/** True when the destination depends on whether the user is an editor, i.e.
 * when that is worth asking at all. Lets the password sign-in skip the server
 * hop for every deeper `next`. */
export function signInDestDependsOnRole(next: string): boolean {
  return next === "/";
}

/**
 * Where the landing sends whoever asked for it, or null to show it: to a
 * visitor, and to a signed-in person who asked for it by name
 * (`LANDING_VIEW_HREF`). Other parameters don't count: a bio link opened in an
 * in-app browser can carry `fbclid` or `utm_*`.
 */
export function landingRedirect(
  view: string | string[] | undefined,
  account: { isEditor: boolean } | null,
): string | null {
  if (!account || view === LANDING_VIEW) return null;
  return postSignInDest("/", account.isEditor);
}
