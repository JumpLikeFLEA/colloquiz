import type { StudySentence } from "./study";
import { gapSplit } from "./test";

/**
 * VIS-011 (docs/decisions/0345, 0348) — what Study's front shows besides the phrase, worked out on
 * the server so the Test's module never reaches the Study player's bundle.
 *
 * The sentence is marked by 0336's gap rule, the one the Test uses to cut a gap (`gapSplit`): the
 * phrase found exactly once at word boundaries, no inflection. A sentence the rule cannot mark is
 * shown unmarked; no sentence shows the phrase alone.
 */
export function studySentence(context: string | null, phrase: string): StudySentence | null {
  if (context === null || context.trim() === "") return null;
  const split = gapSplit(context, phrase);
  if (split === null) return { text: context };
  return { before: split.before, hit: context.slice(split.before.length, context.length - split.after.length), after: split.after };
}

/** The source pill: the lesson the word came from, else the course (an own note with no lesson), else none. */
export const studySource = (w: { lessonTitle: string | null; courseTitle: string | null }): string | null =>
  w.lessonTitle?.trim() || w.courseTitle?.trim() || null;
