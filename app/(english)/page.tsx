import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getPublishedCourses } from "@/lib/publicCatalogue";
import { daySeed, phraseRotation } from "@/lib/coursePhrases/pool";
import { LEARNER_HOME, landingRedirect } from "@/lib/postSignInDest";
import { getSignedInAccount } from "@/lib/signedInAccount";
import { getLearnerHasCourse } from "@/lib/learnerHasCourseServer";
import { LANDING_VIEW } from "@/lib/landingView";
import { parseSurfaceLang, SURFACE_LANG_COOKIE, type SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { AccountPill } from "./AccountPill";
import { ComicPanel } from "./ComicPanel";
import { FloydLogo } from "./FloydLogo";
import { CoursesStage } from "./CoursesStage";
import { HeroBio } from "./HeroBio";
import { HeroTitle } from "./HeroTitle";
import { LandingContent } from "./LandingContent";

/**
 * SHELL-010 — the landing page: header, hero, then the catalogue. Built
 * once, late (docs/handoff.md, "Visual work" §3's landing-page exception);
 * redesigned as the Alina Cher landing by SHELL-027 (docs/decisions/0165).
 * Data is fetched here, server-side; the EN/RU toggle and rendering live in
 * the Client Component `LandingContent`, whose strings come from
 * `./landingCopy.ts` — landing-page-only bilingual copy, kept separate from
 * `lib/alliengll/copy.ts` (still Russian-only, governs every other route;
 * docs/handoff.md, "Audience and language", 2026-09-28 landing exception).
 *
 * Both "Start for free" buttons (hero and closing card) open the onboarding
 * quiz at /start (ONB-002, owner 2026-11-28, docs/decisions/0257), which ends
 * on a route and a free lesson. They used to link to the first published
 * course's first open lesson (SHELL-010, docs/decisions/0070 Decision 2: one
 * tap from `/` to a lesson), and fell back to `#catalogue` whenever that
 * course had no lesson open to the visitor; that read is gone, so this page no
 * longer asks which course is "first". The catalogue below, "All courses" and
 * the header's "Courses" are unchanged: the one-tap path to a course page
 * and from there to a lesson is still there for a visitor who browses.
 */
/** The catalogue's filter params (SHELL-041, 0275), which lived on `/` until 0277. */
const CATALOGUE_PARAMS = ["level", "topic", "price"] as const;

export default async function EnglishLandingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // docs/decisions/0277: the filtered catalogue moved to /courses. A shared filter link to
  // the landing (`/?level=B1&topic=songs#catalogue`) goes there with its picks; the hash is
  // never sent to the server, so it is simply dropped. A bare `/#catalogue` stays here and
  // lands on the courses block, which keeps that id.
  const params = await searchParams;
  const carried = new URLSearchParams();
  for (const key of CATALOGUE_PARAMS) {
    const value = params[key];
    if (typeof value === "string") carried.set(key, value);
  }
  if (carried.size > 0) redirect(`/courses?${carried.toString().replace(/%2C/gi, ",")}`);

  // docs/decisions/0308: the landing is for visitors. Someone already signed in goes to their own
  // place (/my, or /studio for an editor), before any catalogue read. Asked here and not in
  // proxy.ts because it needs the editor check (0117 Decision 2). Anonymous: no network call.
  // SHELL-019 (docs/decisions/0086): server-side, so `/` ships no session-reading JS.
  // 0353: a learner with no course yet stays here, on "Start for free" and the course stage, not
  // an empty /my. The course read is made only for a signed-in non-editor who didn't ask for the
  // landing by name; a failed read sends them to /my (lib/learnerHasCourse.ts).
  const signedIn = await getSignedInAccount();
  const hasCourse =
    signedIn && !signedIn.isEditor && params.view !== LANDING_VIEW ? ((await getLearnerHasCourse()) ?? true) : false;
  const home = landingRedirect(params.view, signedIn && { isEditor: signedIn.isEditor, hasCourse });
  if (home) redirect(home);

  // The courses block's "All N courses" link counts the listed courses (0277).
  const courses = await getPublishedCourses();
  // The dino's phrases in today's order (0277): computed once here, so the first phrase is in
  // the HTML and the browser never re-derives the order.
  const rotation = phraseRotation(courses, daySeed(new Date()));

  // Read on the server so a returning visitor who picked RU gets it in the
  // FIRST response — no client-side re-render/flash, and no hydration
  // mismatch to work around (a useEffect+setState reading localStorage was
  // tried first and rejected: it flashed EN before correcting to the saved
  // RU choice, and the lint rule against setState-in-effect is right that
  // it's the wrong tool here). The cookie is set by the shared
  // LanguageToggle (here or on a course page, docs/decisions/0080);
  // defaults to "en" (2026-09-28 owner call) for a first-time visitor.
  const initialLang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);

  // Under `?view=landing` (0308), and for a learner with no course yet (0353). Both languages are rendered so the
  // landing's client-side toggle can switch the pill with the rest of the
  // page.
  const account = signedIn
    ? {
        en: <AccountPill account={signedIn} lang="en" />,
        ru: <AccountPill account={signedIn} lang="ru" />,
      }
    : null;

  // The hero's server-rendered pieces, once per language (SHELL-027): the
  // client LandingContent picks one with the toggle, so they add no client JS.
  const perLang = (render: (lang: SurfaceLang) => ReactNode): Record<SurfaceLang, ReactNode> => ({
    en: render("en"),
    ru: render("ru"),
  });

  return (
    // flex-1 (not min-h-svh): the root layout's wrapper div already sizes
    // itself to fill the viewport. flex-1 + flex-col lets THIS <main>
    // stretch to fill that wrapper and hand the space down to
    // LandingContent's paper div, so the paper reaches the bottom without
    // forcing a scrollbar.
    <main className="flex flex-1 flex-col">
      <LandingContent
        logo={<FloydLogo variant="full" href={signedIn ? LEARNER_HOME : "/"} />}
        courseCount={courses.length}
        initialLang={initialLang}
        heroTitle={perLang((lang) => <HeroTitle lang={lang} />)}
        heroBio={perLang((lang) => <HeroBio lang={lang} />)}
        comic={perLang((lang) => <ComicPanel lang={lang} />)}
        coursesStage={rotation.length > 0 ? perLang((lang) => <CoursesStage lang={lang} rotation={rotation} courses={courses} />) : null}
        account={account}
      />
    </main>
  );
}
