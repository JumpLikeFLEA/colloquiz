/**
 * The result against the live catalogue (docs/onboarding-quiz.md, "The
 * result"). A course is live when published and listed; playable when live
 * with a lesson open to the viewer. The caller reads the live state on the
 * server and passes it in; nothing here reads the database.
 */
import { buyPath, type Offer } from "../payments/checkout";
import { PACKAGES, type PackageKey } from "./routes";
import type { QuizResult, Route } from "./resolve";

export interface LiveCourse {
  readonly live: boolean;
  readonly title: string;
  readonly level: string;
  readonly firstOpenLessonSlug: string | null;
  /**
   * The price a buy link shows (PAY-012, docs/decisions/0358): the first active offer, EUR
   * first, of a live self-paced course not every lesson of which is open to the viewer. Set
   * only while payments are on (liveRead.ts); absent or null means no buy link.
   */
  readonly offer?: Offer | null;
}

export type LiveState = Readonly<Record<string, LiveCourse | undefined>>;

/** The first catalogue course with an open lesson, the last fallback. */
export interface CatalogueStart {
  readonly courseSlug: string;
  readonly title: string;
  readonly lessonSlug: string;
}

export interface ShownCourse {
  readonly slug: string;
  /** The database title when live, else the spec's. */
  readonly title: string;
  /** The course page when live; null shows Coming soon. */
  readonly href: string | null;
  readonly isStart: boolean;
  /** The row's buy link (PAY-012); null when the course has no price to show. */
  readonly buy: BuyLink | null;
}

/**
 * The course page's buy link (app/(english)/courses/[courseSlug]/page.tsx, PAY-006): the buy
 * page for a signed-in viewer, the sign-in with the buy page as `next` for anyone else.
 */
export interface BuyLink {
  readonly href: string;
  readonly offer: Offer;
}

export interface StartLink {
  readonly href: string;
  readonly courseSlug: string;
  readonly title: string;
}

export interface ShownRoute {
  readonly route: Route;
  readonly courses: readonly ShownCourse[];
  /** Null only when nothing anywhere is playable. */
  readonly start: StartLink | null;
  /** The route has no playable course; `start` is a course from elsewhere. */
  readonly nothingPlayable: boolean;
}

export interface ShownResult {
  readonly result: QuizResult;
  readonly routes: readonly ShownRoute[];
  /** Live song courses, each linking to its page; null when fun did not lead to the showcase. */
  readonly songs: readonly ShownCourse[] | null;
  readonly showSongsNote: boolean;
}

const coursePath = (slug: string) => `/courses/${slug}`;

function playable(live: LiveState, slug: string): StartLink | null {
  const c = live[slug];
  if (!c?.live || !c.firstOpenLessonSlug) return null;
  return { href: `${coursePath(slug)}/${c.firstOpenLessonSlug}`, courseSlug: slug, title: c.title };
}

function specTitle(pkg: PackageKey, slug: string): string {
  return PACKAGES[pkg].courses.find((c) => c.slug === slug)?.title ?? slug;
}

function buyLink(slug: string, offer: Offer, signedIn: boolean): BuyLink {
  const path = buyPath(slug);
  return { href: signedIn ? path : `/login?${new URLSearchParams({ next: path }).toString()}`, offer };
}

function shown(live: LiveState, pkg: PackageKey, slug: string, start: string | null, signedIn: boolean): ShownCourse {
  const c = live[slug];
  return {
    slug,
    title: c?.live ? c.title : specTitle(pkg, slug),
    href: c?.live ? coursePath(slug) : null,
    isStart: slug === start,
    buy: c?.live && c.offer ? buyLink(slug, c.offer, signedIn) : null,
  };
}

/** `signedIn` picks only the buy links' href; nothing on the result asks for a sign-in. */
export function showResult(
  result: QuizResult,
  live: LiveState,
  catalogue: CatalogueStart | null,
  signedIn = false,
): ShownResult {
  const p1Start =
    PACKAGES.p1.courses.map((c) => playable(live, c.slug)).find((s) => s !== null) ?? null;
  const fallback: StartLink | null =
    p1Start ??
    (catalogue
      ? { href: `${coursePath(catalogue.courseSlug)}/${catalogue.lessonSlug}`, courseSlug: catalogue.courseSlug, title: catalogue.title }
      : null);

  const routes = result.routes.map((route): ShownRoute => {
    const own = route.order.map((s) => playable(live, s)).find((s) => s !== null) ?? null;
    return {
      route,
      courses: route.order.map((s) => shown(live, route.package, s, route.start, signedIn)),
      start: own ?? fallback,
      nothingPlayable: own === null,
    };
  });

  const songCourses = PACKAGES.songs.courses.map((c) => c.slug);
  const songs = result.songs
    ? songCourses.filter((s) => live[s]?.live).map((s) => shown(live, "songs", s, null, signedIn))
    : null;
  const showSongsNote =
    result.songsNoteCandidate && !songCourses.some((s) => live[s]?.live && live[s]?.level === "A2");

  return { result, routes, songs, showSongsNote };
}
