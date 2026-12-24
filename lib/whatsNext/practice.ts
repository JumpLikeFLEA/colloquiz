/**
 * "What would you like to practise?" (docs/decisions/0354 Decision 6): one card
 * per package of the level with a live course the learner has not completed.
 * Pure; the caller passes the learner's state.
 */
import { PACKAGES } from "../onboarding/routes";
import { pluralize } from "../pluralCategory";
import { packagesLeft, unfinishedLive } from "./resolve";
import type { PracticeLevel, SoldPackage } from "./data";

const LEVEL_PARAM: Readonly<Record<string, PracticeLevel>> = { a2: "A2", b1: "B1" };

/** `/practice/[level]`'s segment: exactly `a2` or `b1`; anything else is a 404. */
export function parsePracticeLevel(param: string): PracticeLevel | null {
  return Object.hasOwn(LEVEL_PARAM, param) ? LEVEL_PARAM[param] : null;
}

export function practicePath(level: PracticeLevel): string {
  return `/practice/${level.toLowerCase()}`;
}

/** A card's pill, as the mockups word it: "4 курса · A2", "4 courses · B1+" (the spec's package size and tag). */
export function packageTag(pkg: SoldPackage, lang: "ru" | "en"): string {
  const { courses, level } = PACKAGES[pkg];
  const n = courses.length;
  const word =
    lang === "ru"
      ? pluralize(n, "ru", { one: "курс", few: "курса", many: "курсов", other: "курса" })
      : pluralize(n, "en", { one: "course", other: "courses" });
  return `${n} ${word} · ${level}`;
}

export interface PracticeCard {
  readonly pkg: SoldPackage;
  /** "Try it for free" opens this course: its first live course the learner has not completed. */
  readonly course: string;
}

export interface PracticeView {
  readonly level: PracticeLevel;
  readonly cards: readonly PracticeCard[];
  /** The spec's heading changes when one package is left. */
  readonly heading: "many" | "one";
}

/** Null when nothing is left at that level: the link to the picker is not shown either. */
export function practiceView(
  level: PracticeLevel,
  live: ReadonlySet<string>,
  completed: ReadonlySet<string>,
): PracticeView | null {
  const cards = packagesLeft(level, live, completed).map((pkg) => ({
    pkg,
    course: unfinishedLive(pkg, live, completed)[0] as string,
  }));
  if (cards.length === 0) return null;
  return { level, cards, heading: cards.length === 1 ? "one" : "many" };
}
