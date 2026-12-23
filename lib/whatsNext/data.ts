/**
 * The "What's next?" spec's links between courses and packages, as data
 * (Floyd_тексты_финального_экрана_курсов.md, docs/decisions/0354). The
 * packages themselves, their courses and their order are the onboarding
 * quiz's (`lib/onboarding/routes.ts`), one list for both features. No copy
 * lives here: the strings are beside the pages, keyed by slug and package.
 */
import { PACKAGES, type PackageKey } from "../onboarding/routes";

/** The packages sold as bundles: every package but the quiz's songs showcase. */
export type SoldPackage = Exclude<PackageKey, "songs">;

export const SOLD_PACKAGES: readonly SoldPackage[] = ["p1", "p2", "p3", "p4", "p5", "p6"];

/** The level a package's practice picker belongs to: B1+ (p6) is shown with B1. */
export type PracticeLevel = "A2" | "B1";

export const PRACTICE_LEVEL: Readonly<Record<SoldPackage, PracticeLevel>> = {
  p1: "A2",
  p2: "A2",
  p3: "A2",
  p4: "B1",
  p5: "B1",
  p6: "B1",
};

/** "Другое направление": one quieter link per package, to this course. */
export const OTHER_DIRECTION: Readonly<Record<SoldPackage, string>> = {
  p1: "groundhog-day",
  p2: "no-way",
  p3: "no-way",
  p4: "never-have-i-ever",
  p5: "tricky-pairs",
  p6: "tricky-pairs",
};

/** "Пройден весь пакет": the package (or the songs catalogue) the spec offers next. */
export const AFTER_PACKAGE: Readonly<Record<SoldPackage, SoldPackage | "songs">> = {
  p1: "p4",
  p2: "p5",
  p3: "p4",
  p4: "p5",
  p5: "p4",
  p6: "songs",
};

/** "Следующий непройденный пакет B1 или B1+", in the spec's order. */
export const B1_FALLBACK_ORDER: readonly SoldPackage[] = ["p4", "p5", "p6"];

export type OutsideTarget = { readonly kind: "course"; readonly slug: string } | { readonly kind: "songs" };

const SONGS: OutsideTarget = { kind: "songs" };

/**
 * "Курсы вне пакетов": every song course (the spec's "course on one song" row)
 * and Shine On lead to the catalogue's Songs filter; the two film courses lead
 * to each other.
 */
export const OUTSIDE: Readonly<Record<string, OutsideTarget>> = {
  ...Object.fromEntries(PACKAGES.songs.courses.map((c) => [c.slug, SONGS])),
  "shine-on": SONGS,
  "being-human-is-hard": { kind: "course", slug: "can-men-and-women-be-friends" },
  "can-men-and-women-be-friends": { kind: "course", slug: "being-human-is-hard" },
};

/** "Ссылка на пакет после песен и фильмов". */
export const OUTSIDE_OTHER_DIRECTION = "tricky-pairs";

/** The courses of a sold package, in its cycle order. */
export function packageSlugs(pkg: SoldPackage): string[] {
  return PACKAGES[pkg].courses.map((c) => c.slug);
}

/** The sold package a course belongs to, or null. */
export function packageOf(slug: string): SoldPackage | null {
  return SOLD_PACKAGES.find((p) => packageSlugs(p).includes(slug)) ?? null;
}
