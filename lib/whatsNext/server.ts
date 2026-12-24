import "server-only";
import { getPublicCourse } from "@/lib/coursePage";
import { getCourseAttemptSummary } from "@/lib/courseAttempts";
import { isCourseComplete } from "@/lib/courseCompletion";
import { pickContinueLesson } from "@/lib/continueLesson";
import { firstOpenLesson } from "@/lib/coursePageProgress";
import { getPublishedCourses } from "@/lib/publicCatalogue";
import { bundleBuyPath, type OfferCurrency } from "@/lib/payments/checkout";
import { getActiveBundle, getActiveOffers, getBundleQuote, paymentsOn } from "@/lib/payments/checkoutServer";
import type { CefrLevel } from "@/lib/courseLevels";
import { SOLD_PACKAGES, packageOf, packageSlugs, type PracticeLevel, type SoldPackage } from "./data";
import { resolveWhatsNext, type WhatsNext } from "./resolve";
import { practiceView } from "./practice";
import { packageBand } from "./band";
import type { BundlePrice } from "./bundlePrice";

/**
 * The "What's next?" page's reads (docs/decisions/0354), under the visitor's own session. Which
 * screen is the resolver's (resolve.ts); this reads what it needs and nothing is recomputed:
 *   - complete:     isCourseComplete over course_lesson_states and get_course_attempt_summary,
 *                   the rule the course page and the player use (0143);
 *   - full access:  no lesson `needs_entitlement` in course_lesson_states (Decision 7), so a
 *                   bought, granted or passed course and a free one all count;
 *   - live:         published and listed (the catalogue's read);
 *   - the band:     bundle_quote (145) and the courses' active offers (0355).
 * An anonymous visitor has no completions (their progress is in the browser, Decision 9).
 */

export type CourseCard = {
  slug: string;
  title: string;
  level: CefrLevel;
  coverImageUrl: string | null;
  /** The learner's next open lesson of the course; lesson 1 when not started (Decision 10). */
  href: string;
};

export type PackageBandView = {
  currency: OfferCurrency;
  price: BundlePrice;
  /** None of the bundle owned: "Full package"; else the price is a top-up for the rest (0355). */
  full: boolean;
  titles: string[];
  buyHref: string;
};

export type WhatsNextPage =
  | { kind: "not_found" }
  /** Not a course the spec lists, or a signed-in learner who has not finished it. */
  | { kind: "course_page" }
  | {
      kind: "course";
      courseId: string;
      finishedTitle: string;
      pkg: SoldPackage;
      target: CourseCard;
      ownsPackage: boolean;
      band: PackageBandView | null;
      otherDirection: { slug: string; title: string } | null;
    }
  | {
      kind: "package";
      finishedTitle: string;
      pkg: SoldPackage;
      courses: { slug: string; title: string }[];
      target: { kind: "course"; pkg: SoldPackage; named: boolean; card: CourseCard } | { kind: "songs" };
      /** "I want more practice at A2/B1" (PROG-029): null when no package of the level is left. */
      practice: PracticeLevel | null;
    }
  | {
      kind: "outside";
      courseId: string;
      finishedTitle: string;
      target: CourseCard | null;
      packageLink: { slug: string; title: string } | null;
    };

type Facts = {
  id: string;
  card: CourseCard;
  complete: boolean;
  fullAccess: boolean;
};

async function readFacts(slug: string): Promise<Facts | null> {
  const course = await getPublicCourse(slug);
  if (course.state === "not_found") return null;
  const attempts = await getCourseAttemptSummary(course.id);
  const lesson = pickContinueLesson(course.lessons, attempts, null) ?? firstOpenLesson(course.lessons);
  return {
    id: course.id,
    card: {
      slug,
      title: course.title,
      level: course.level,
      coverImageUrl: course.coverImageUrl,
      href: lesson ? `/courses/${slug}/${lesson.slug}` : `/courses/${slug}`,
    },
    complete: isCourseComplete(course.lessons, attempts),
    fullAccess: course.lessons.every((l) => l.state !== "needs_entitlement"),
  };
}

async function readAll(slugs: Iterable<string>): Promise<Map<string, Facts>> {
  const unique = [...new Set(slugs)];
  const facts = await Promise.all(unique.map(readFacts));
  return new Map(unique.flatMap((s, i) => (facts[i] ? [[s, facts[i]] as const] : [])));
}

async function readBand(pkg: SoldPackage, signedIn: boolean, preferred: OfferCurrency | null): Promise<PackageBandView | null> {
  if (!paymentsOn()) return null;
  const [bundle, quote] = await Promise.all([getActiveBundle(pkg), getBundleQuote(pkg)]);
  if (!bundle || !quote.ok) return null;
  const offers = new Map(await Promise.all(quote.left.map(async (id) => [id, await getActiveOffers(id)] as const)));
  const band = packageBand(quote, offers, preferred);
  if (!band) return null;
  const titleById = new Map(bundle.courses.map((c) => [c.id, c.title]));
  return {
    currency: band.currency,
    price: band.price,
    full: quote.ownedCount === 0,
    titles: band.courseIds.map((id) => titleById.get(id) ?? ""),
    buyHref: signedIn ? bundleBuyPath(pkg) : `/login?${new URLSearchParams({ next: bundleBuyPath(pkg) }).toString()}`,
  };
}

export async function getWhatsNextPage(
  courseSlug: string,
  opts: { signedIn: boolean; preferredCurrency: OfferCurrency | null },
): Promise<WhatsNextPage> {
  const [finished, catalogue] = await Promise.all([readFacts(courseSlug), getPublishedCourses()]);
  if (!finished) return { kind: "not_found" };
  if (opts.signedIn && !finished.complete) return { kind: "course_page" };
  const live = new Set(catalogue.map((c) => c.slug));

  // First pass: the finished course's own package (all it needs unless the package is done).
  const first = resolveWhatsNext(courseSlug, await stateFor(courseSlug, live, opts.signedIn, false));
  if (first.kind === "none") return { kind: "course_page" };
  // A finished package's target may be any other package: read them all, once.
  const result: WhatsNext =
    first.kind === "package" && opts.signedIn ? resolveWhatsNext(courseSlug, await stateFor(courseSlug, live, true, true)) : first;

  const needed = new Set<string>();
  if (result.kind === "course") {
    needed.add(result.target);
    if (result.otherDirection) needed.add(result.otherDirection);
  } else if (result.kind === "package") {
    result.courses.forEach((s) => needed.add(s));
    if (result.target.kind === "package") needed.add(result.target.course);
  } else if (result.kind === "outside") {
    if (result.target.kind === "course") needed.add(result.target.slug);
    if (result.otherDirection) needed.add(result.otherDirection);
  }
  const facts = await readAll(needed);
  const link = (slug: string | null) => {
    const f = slug ? facts.get(slug) : undefined;
    return f ? { slug: f.card.slug, title: f.card.title } : null;
  };
  const finishedTitle = finished.card.title;

  switch (result.kind) {
    case "course": {
      const target = facts.get(result.target);
      if (!target) return { kind: "course_page" };
      return {
        kind: "course",
        courseId: finished.id,
        finishedTitle,
        pkg: result.pkg,
        target: target.card,
        ownsPackage: result.ownsPackage,
        band: result.ownsPackage ? null : await readBand(result.pkg, opts.signedIn, opts.preferredCurrency),
        otherDirection: link(result.otherDirection),
      };
    }
    case "package": {
      const t = result.target;
      const card = t.kind === "package" ? facts.get(t.course)?.card : undefined;
      return {
        kind: "package",
        finishedTitle,
        pkg: result.pkg,
        courses: result.courses.flatMap((s) => link(s) ?? []),
        target: t.kind === "package" && card ? { kind: "course", pkg: t.pkg, named: t.named, card } : { kind: "songs" },
        practice: result.practice,
      };
    }
    case "outside":
      return {
        kind: "outside",
        courseId: finished.id,
        finishedTitle,
        target: result.target.kind === "course" ? (facts.get(result.target.slug)?.card ?? null) : null,
        packageLink: link(result.otherDirection),
      };
    case "none":
      return { kind: "course_page" };
  }
}

/** The resolver's input. `wide` reads every live sold-package course, else only the finished one's package. */
async function stateFor(courseSlug: string, live: ReadonlySet<string>, signedIn: boolean, wide: boolean) {
  const own = packageOf(courseSlug);
  const scope = wide ? SOLD_PACKAGES.flatMap(packageSlugs) : own ? packageSlugs(own) : [];
  const facts = await readAll(scope.filter((s) => live.has(s)));
  return {
    completed: new Set(signedIn ? [...facts].filter(([, f]) => f.complete).map(([s]) => s) : []),
    live,
    fullAccess: new Set([...facts].filter(([, f]) => f.fullAccess).map(([s]) => s)),
  };
}

export type PracticeCardView = {
  pkg: SoldPackage;
  /** "Try it for free": the card's course, at the learner's next open lesson (lesson 1 when not started). */
  course: CourseCard;
  /** Every live course of the package open to the learner (Decision 7): no price, "Already in your package". */
  ownsPackage: boolean;
  band: PackageBandView | null;
};

export type PracticePage = { kind: "empty" } | { kind: "cards"; heading: "many" | "one"; cards: PracticeCardView[] };

/**
 * "What would you like to practise?" (PROG-029, 0354 Decision 6): a card per package of the level
 * with a live course the learner has not completed. A signed-out visitor has no completions
 * (Decision 9), so every package of the level with a live course is listed.
 */
export async function getPracticePage(
  level: PracticeLevel,
  opts: { signedIn: boolean; preferredCurrency: OfferCurrency | null },
): Promise<PracticePage> {
  const catalogue = await getPublishedCourses();
  const live = new Set(catalogue.map((c) => c.slug));
  const scope = SOLD_PACKAGES.flatMap(packageSlugs).filter((s) => live.has(s));
  const facts = await readAll(scope);
  const completed = new Set(opts.signedIn ? [...facts].filter(([, f]) => f.complete).map(([s]) => s) : []);
  const view = practiceView(level, live, completed);
  if (!view) return { kind: "empty" };
  const cards = await Promise.all(
    view.cards.map(async ({ pkg, course }): Promise<PracticeCardView | null> => {
      const f = facts.get(course);
      if (!f) return null;
      const ownsPackage = packageSlugs(pkg)
        .filter((s) => live.has(s))
        .every((s) => facts.get(s)?.fullAccess === true);
      return {
        pkg,
        course: f.card,
        ownsPackage,
        band: ownsPackage ? null : await readBand(pkg, opts.signedIn, opts.preferredCurrency),
      };
    }),
  );
  const shown = cards.filter((c): c is PracticeCardView => c !== null);
  if (shown.length === 0) return { kind: "empty" };
  return { kind: "cards", heading: shown.length === 1 ? "one" : "many", cards: shown };
}
