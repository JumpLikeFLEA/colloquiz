/**
 * Which "What's next?" screen a finished course gets (docs/decisions/0354).
 * Pure: the caller reads the learner's state on the server and passes it in.
 *
 * - `course`: the next unfinished live course in the package's cycle, after
 *   the one finished (0354 Decision 4).
 * - `package`: every live course of the package is complete (Decision 5).
 * - `outside`: a course outside the packages (songs, films).
 * - `none`: a course the spec does not list; the player keeps "Next course".
 */
import {
  AFTER_PACKAGE,
  B1_FALLBACK_ORDER,
  OTHER_DIRECTION,
  OUTSIDE,
  OUTSIDE_OTHER_DIRECTION,
  PRACTICE_LEVEL,
  SOLD_PACKAGES,
  packageOf,
  packageSlugs,
  type PracticeLevel,
  type SoldPackage,
} from "./data";

export interface LearnerState {
  /** Courses the learner has completed. The finished course counts whether or not it is here. */
  readonly completed: ReadonlySet<string>;
  /** Published and listed courses (the quiz's "live", lib/onboarding/playable.ts). */
  readonly live: ReadonlySet<string>;
  /** Courses with no published lesson the learner still needs to buy (course_lesson_states). */
  readonly fullAccess: ReadonlySet<string>;
}

export type PackageTarget =
  | {
      readonly kind: "package";
      readonly pkg: SoldPackage;
      /** The first live course of that package the learner has not completed. */
      readonly course: string;
      /** False when the spec's own target was complete and this is the fallback. */
      readonly named: boolean;
    }
  | { readonly kind: "songs" };

export type WhatsNext =
  | {
      readonly kind: "course";
      readonly finished: string;
      readonly pkg: SoldPackage;
      readonly target: string;
      readonly ownsPackage: boolean;
      readonly otherDirection: string | null;
    }
  | {
      readonly kind: "package";
      readonly finished: string;
      readonly pkg: SoldPackage;
      /** The package's live courses, all complete, in package order. */
      readonly courses: readonly string[];
      readonly target: PackageTarget;
      /** The practice link's level; null when no package at that level is left. */
      readonly practice: PracticeLevel | null;
    }
  | {
      readonly kind: "outside";
      readonly finished: string;
      readonly target: { readonly kind: "course"; readonly slug: string } | { readonly kind: "songs" };
      readonly otherDirection: string | null;
    }
  | { readonly kind: "none"; readonly finished: string };

/** The package's live courses the learner has not completed, in package order. */
export function unfinishedLive(pkg: SoldPackage, live: ReadonlySet<string>, done: ReadonlySet<string>): string[] {
  return packageSlugs(pkg).filter((s) => live.has(s) && !done.has(s));
}

/** Every live course of the package complete; a package with no live course is not complete. */
export function isPackageComplete(pkg: SoldPackage, live: ReadonlySet<string>, done: ReadonlySet<string>): boolean {
  const liveSlugs = packageSlugs(pkg).filter((s) => live.has(s));
  return liveSlugs.length > 0 && liveSlugs.every((s) => done.has(s));
}

/** The packages of a level with a live course left to do, in package order. */
export function packagesLeft(level: PracticeLevel, live: ReadonlySet<string>, done: ReadonlySet<string>): SoldPackage[] {
  return SOLD_PACKAGES.filter((p) => PRACTICE_LEVEL[p] === level && unfinishedLive(p, live, done).length > 0);
}

function packageTarget(finished: SoldPackage, live: ReadonlySet<string>, done: ReadonlySet<string>): PackageTarget {
  const named = AFTER_PACKAGE[finished];
  if (named === "songs") return { kind: "songs" };
  const candidates = [named, ...B1_FALLBACK_ORDER.filter((p) => p !== named)].filter((p) => p !== finished);
  for (const pkg of candidates) {
    const [course] = unfinishedLive(pkg, live, done);
    if (course) return { kind: "package", pkg, course, named: pkg === named };
  }
  return { kind: "songs" };
}

export function resolveWhatsNext(finished: string, state: LearnerState): WhatsNext {
  const done = new Set(state.completed).add(finished);
  const { live } = state;

  const pkg = packageOf(finished);
  if (pkg) {
    if (isPackageComplete(pkg, live, done)) {
      const level = PRACTICE_LEVEL[pkg];
      return {
        kind: "package",
        finished,
        pkg,
        courses: packageSlugs(pkg).filter((s) => live.has(s)),
        target: packageTarget(pkg, live, done),
        practice: packagesLeft(level, live, done).length > 0 ? level : null,
      };
    }
    const cycle = packageSlugs(pkg);
    const at = cycle.indexOf(finished);
    const after = [...cycle.slice(at + 1), ...cycle.slice(0, at)];
    // Not complete means a live course is left, and the finished one is done.
    const target = after.find((s) => live.has(s) && !done.has(s)) as string;
    const ownsPackage = cycle.filter((s) => live.has(s)).every((s) => state.fullAccess.has(s));
    const other = OTHER_DIRECTION[pkg];
    return {
      kind: "course",
      finished,
      pkg,
      target,
      ownsPackage,
      otherDirection: !ownsPackage && live.has(other) ? other : null,
    };
  }

  const outside = Object.hasOwn(OUTSIDE, finished) ? OUTSIDE[finished] : undefined;
  if (outside) {
    const target =
      outside.kind === "course" && live.has(outside.slug) && !done.has(outside.slug) ? outside : ({ kind: "songs" } as const);
    return {
      kind: "outside",
      finished,
      target,
      otherDirection: live.has(OUTSIDE_OTHER_DIRECTION) ? OUTSIDE_OTHER_DIRECTION : null,
    };
  }

  return { kind: "none", finished };
}
