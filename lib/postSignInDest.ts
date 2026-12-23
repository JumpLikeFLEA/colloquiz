import { LANDING_VIEW } from "./landingView";

/**
 * Where a signed-in person's `/` is: Studio for someone who can edit at least
 * one course (SHELL-021, docs/decisions/0109 Decision 4, 0117), the learner
 * home for a learner who has a course (docs/decisions/0308), and the landing
 * itself for a learner who has none yet (docs/decisions/0353): its "Start for
 * free" and course stage are what a new account needs, not an empty /my.
 *
 * Two moments, one rule. Right after a sign-in, `postSignInDest` decides only
 * editor vs learner: a learner's `/` stays `/`, because whether they have a
 * course takes a database read that the browser-side password sign-in
 * (AuthScreen) cannot make. The landing then applies `landingRedirect`, which
 * has that answer, on that request and on every later visit.
 *
 * "/" is also what an absent `next` becomes on every sign-in path, and what
 * the landing header's "Log in" sends (app/(english)/LandingHeader.tsx). Any
 * deeper `next` (a lesson, an invite, /app/...) wins.
 *
 * Exact match on "/": `/?source=…` is left alone here. The landing itself then
 * applies `landingRedirect`, which reads only `view`, so it ends in the same
 * place.
 *
 * Pure: the caller resolves `next` (authDest / safeNext), `isEditor`
 * (lib/studioEditor.ts) and `hasCourse` (lib/learnerHasCourse.ts) and passes
 * them in. Only for a request that HAS a user: a signed-out one sent to /my
 * would bounce to /login.
 */
export const STUDIO_HOME = "/studio";
export const LEARNER_HOME = "/my";

export function postSignInDest(next: string, isEditor: boolean): string {
  if (next !== "/") return next;
  return isEditor ? STUDIO_HOME : "/";
}

/** True when the destination depends on whether the user is an editor, i.e.
 * when that is worth asking at all. Lets the password sign-in skip the server
 * hop for every deeper `next`. */
export function signInDestDependsOnRole(next: string): boolean {
  return next === "/";
}

/**
 * Where the landing sends whoever asked for it, or null to show it: to a
 * visitor, to a learner with no course yet (0353), and to a signed-in person
 * who asked for it by name (`LANDING_VIEW_HREF`). Other parameters don't
 * count: a bio link opened in an in-app browser can carry `fbclid` or `utm_*`.
 *
 * `hasCourse` is read only for a non-editor, non-`view=landing` request
 * (app/(english)/page.tsx); an editor's is ignored.
 */
export function landingRedirect(
  view: string | string[] | undefined,
  account: { isEditor: boolean; hasCourse: boolean } | null,
): string | null {
  if (!account || view === LANDING_VIEW) return null;
  if (account.isEditor) return STUDIO_HOME;
  return account.hasCourse ? LEARNER_HOME : null;
}

/**
 * Where the Floyd logo in an English header links (BandTopBar, the landing header). Signed out:
 * the landing. An editor: `/my`, not `/studio`, because they are looking at the learner's side and
 * `/my` carries the Studio row (0308 Decision 5). A learner: `/`, so the landing decides as it does
 * for a visit (0353): `/my` for a learner with a course, the landing itself for one with none, who
 * would otherwise reach an empty `/my` from a lesson page. A learner with a course takes one 307.
 */
export function wordmarkHref(account: { isEditor: boolean } | null): string {
  if (!account) return "/";
  return account.isEditor ? LEARNER_HOME : "/";
}
