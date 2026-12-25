/**
 * The English surface's EN/RU choice (docs/decisions/0080). One toggle and one
 * saved choice, shared by the landing, the catalogue, the course page, every My
 * learning page (0361), from 0363 /start, /dino, /practice, checkout, its
 * return page, What's next, /completed, /join, /pass and /invite, and from 0364
 * every lesson page, the lesson preview and its Visitor view, and /runs, and
 * from 0365 sign-in, sign-up and reset on the Floyd entry (those sit under the
 * Colloquiz layout, so `pageLangForPath` does not cover them: the paper frame
 * sets `<html lang>` itself). The 404 and the error boundary stay Russian.
 *
 * Pure, so it is unit-tested and safe to import from a Client Component
 * (HtmlLangSync). Reading the cookie itself (`next/headers`) stays in
 * the Server Components and the Server Action that need it.
 */

export type SurfaceLang = "ru" | "en";

/** The cookie holding the saved choice. The value still says "landing"
 * because the toggle started there (2026-09-28); renaming it would drop
 * every visitor's saved choice for no benefit. */
export const SURFACE_LANG_COOKIE = "colloquiz_landing_lang";

/** A first-time visitor with no cookie sees English (owner, 2026-09-28). */
export const DEFAULT_SURFACE_LANG: SurfaceLang = "en";

/** 1 year: "remember this visitor's choice", not a session default. */
export const SURFACE_LANG_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** The saved choice from a raw cookie value; anything unrecognised (absent,
 * tampered, a future locale) falls back to the default. */
export function parseSurfaceLang(value: string | undefined): SurfaceLang {
  return value === "ru" || value === "en" ? value : DEFAULT_SURFACE_LANG;
}

const COURSE_PAGE = /^\/courses\/[^/]+$/;
// docs/decisions/0277: the catalogue's own page, with the shared toggle.
const CATALOGUE_PAGE = /^\/courses$/;
const LESSON_PAGE = /^\/courses\/[^/]+\/[^/]+$/;
// COH-003 (0107), TCH-001 (0148), the free-access pass (0307): the invite, join and pass link
// pages. From docs/decisions/0363 all three carry the switch and follow the saved choice.
const LINK_PAGE = /^\/(invite|join|pass)\/[^/]+$/;
const RUN_PAGE = /^\/runs\/[^/]+$/;
// /my and the learner pages under it, which follow the saved choice the same way:
// /my/settings (docs/decisions/0181), /my/notebook (0240), /my/messages and a thread (0151), and
// the Quiz hub with its four modes (0341..0344, 0357; from docs/decisions/0361 every My learning page
// carries the switch).
const MY_PAGE = /^\/my(\/settings|\/notebook|\/messages(\/[^/]+)?|\/quiz(\/(study|test|match|doors))?)?$/;
// PROG-008 (docs/decisions/0209): a course-complete share link's page; the switch from 0363.
const COMPLETED_PAGE = /^\/completed\/[^/]+$/;
// ONB-002 (docs/decisions/0257): the onboarding quiz follows the saved choice; so does the secret
// dino game (0278), in the same pattern rather than a new one, and the practice picker (PROG-029,
// docs/decisions/0354), /practice/a2 and /practice/b1 only. All three carry the switch (0363).
const START_PAGE = /^\/(start|dino|practice\/(a2|b1))$/;
// docs/decisions/0276: the author's lesson preview draws the lesson page; so does its Visitor view
// (AUTH-029, docs/decisions/0324), the lesson page's denied screens. From docs/decisions/0364 both
// carry the switch and follow the saved choice, as the lesson page does.
const PREVIEW_PAGE = /^\/preview\/lessons\/[^/]+(\/visitor)?$/;
// PAY-006 (docs/decisions/0317): the checkout and return pages sit where a lesson slug would,
// so they are matched before LESSON_PAGE. They follow the saved choice, with the switch from
// docs/decisions/0363. A bundle's
// two pages (PAY-011, /packages/<key>/buy|purchase) are the same pages for a bundle. The
// "What's next?" page (PROG-028, docs/decisions/0354) sits there too and follows the saved
// choice the same way.
const CHECKOUT_PAGE = /^\/(courses|packages)\/[^/]+\/(buy|purchase|next)$/;

/** The 404 and the error boundary's chrome is Russian on every path they
 * can appear on (docs/handoff.md, "Audience and language"). They render on
 * the URL that failed, so the path alone can't tell them apart from the page
 * that should have rendered there; they claim this language themselves
 * (`PageLang`, app/(english)/HtmlLang.tsx). */
export const BOUNDARY_LANG: SurfaceLang = "ru";

function trimPath(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
}

/**
 * The language of the interface chrome on `pathname`, which is what
 * `<html lang>` must say (WCAG 2.1 SC 3.1.1; SHELL-018):
 *
 *   /                       → the saved choice (the landing has the toggle)
 *   /courses                → the saved choice (the catalogue has the toggle, 0277)
 *   /courses/<course>       → the saved choice (the page has the toggle)
 *   /my, /my/settings, /my/notebook,
 *   /my/messages[/<teacher>],
 *   /my/quiz[/study|test|match|doors]
 *                           → the saved choice, with the toggle in the My learning header
 *                             (PROG-002, docs/decisions/0120; the pages under it, 0151, 0181,
 *                             0240, 0341; the switch on every page, 0361)
 *   /completed/<course>     → the saved choice, with the toggle (PROG-008, 0209; 0363)
 *   /start, /dino, /practice/a2, /practice/b1
 *                           → the saved choice, with the toggle (ONB-002, owner 2026-11-28,
 *                             0257; the secret game, 0278; PROG-029; the toggle, 0363)
 *   /courses/<c>/buy, /courses/<c>/purchase, /courses/<c>/next,
 *   /packages/<p>/buy, /packages/<p>/purchase
 *                           → the saved choice, with the toggle (PAY-006, 0317; PROG-028;
 *                             PAY-011; 0363); a lesson slugged buy or purchase is
 *                             unreachable (0317 Decision 4), and the static `next`
 *                             segment shadows a lesson slugged next the same way
 *   /invite/<token>, /join/<token>, /pass/<token>
 *                           → the saved choice, with the toggle (COH-003, TCH-001, 0307; 0363)
 *   /courses/<c>/<lesson>, /runs/<run>,
 *   /preview/lessons/<id>[/visitor]
 *                           → the saved choice, with the toggle in the lesson's band (a lesson,
 *                             the before/after screen COH-005, the author's preview 0276 and its
 *                             Visitor view 0324; docs/decisions/0364, reversing 0080 Decision 5)
 *   anything else           → "ru" (404 and error pages stay Russian)
 */
export function pageLangForPath(pathname: string, savedLang: SurfaceLang): SurfaceLang {
  const path = trimPath(pathname);
  const pages = [MY_PAGE, CATALOGUE_PAGE, COURSE_PAGE, COMPLETED_PAGE, START_PAGE, CHECKOUT_PAGE, LINK_PAGE, LESSON_PAGE, PREVIEW_PAGE, RUN_PAGE];
  return path === "/" || pages.some((page) => page.test(path)) ? savedLang : BOUNDARY_LANG;
}
