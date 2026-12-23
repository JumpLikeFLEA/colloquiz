/**
 * "What would you like to practise?" (docs/decisions/0354 Decision 6): one card
 * per package of the level with a live course the learner has not completed.
 * Pure; the caller passes the learner's state.
 */
import { packagesLeft, unfinishedLive } from "./resolve";
import type { PracticeLevel, SoldPackage } from "./data";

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
