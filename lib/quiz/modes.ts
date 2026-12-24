import { normalizeSlotAnswer } from "../items/normalizeSlotAnswer";

/**
 * VOC-007 (docs/decisions/0341) — the Quiz's modes and what each needs (Dino Doors, the fourth, is
 * docs/decisions/0357). Pure: the hub and
 * the entry on /my read `my_vocabulary(p_quiz => true)`, which already drops long own notes and
 * words with no translation (136); this counts what is left.
 */
export type QuizMode = "study" | "test" | "match" | "doors";

export const QUIZ_MODES: readonly QuizMode[] = ["study", "test", "match", "doors"];

/**
 * Words a mode needs, counted on distinct translations. Study 1, Test 4, Match 6 (the design's
 * values, docs/ui-decisions.md "Vocabulary and Quiz design picks"). Test's pick question needs
 * three other translations to offer and true-or-false needs one (0336); Match is six pairs. Dino
 * Doors 6: a flight is six words, each with another of the pool's translations behind the second
 * door (0357).
 */
export const QUIZ_MIN: Record<QuizMode, number> = { study: 1, test: 4, match: 6, doors: 6 };

/**
 * Whether a mode's route exists. A disabled mode says "Coming soon" instead of linking to a 404;
 * VOC-008, VOC-009 and VOC-010 each flip their own entry in the commit that builds the route.
 */
export const QUIZ_MODE_BUILT: Record<QuizMode, boolean> = { study: true, test: true, match: true, doors: true };

export type QuizWord = { translation: string | null; fitsRule: boolean; courseId: string | null };

/**
 * The words the Quiz can play under a filter, counted by distinct translation: two words with the
 * same translation after `normalizeSlotAnswer` (0014, the comparison 0336 uses for distractors)
 * count once, since Match would show two identical tiles and Test could not tell them apart. A
 * word outside the rule or with no translation is not counted. `courseId` null is every course.
 */
export function usableWordCount(words: readonly QuizWord[], courseId: string | null): number {
  const seen = new Set<string>();
  for (const w of words) {
    if (!w.fitsRule || w.translation === null) continue;
    if (courseId !== null && w.courseId !== courseId) continue;
    const key = normalizeSlotAnswer(w.translation);
    if (key !== "") seen.add(key);
  }
  return seen.size;
}

export type ModeState = { enabled: true } | { enabled: false; reason: "needs_words"; need: number; missing: number } | { enabled: false; reason: "not_built" };

/** A mode is off below its minimum (and says how many more words it needs), or while its route is not built. */
export function modeState(mode: QuizMode, count: number, built: Record<QuizMode, boolean> = QUIZ_MODE_BUILT): ModeState {
  const need = QUIZ_MIN[mode];
  if (count < need) return { enabled: false, reason: "needs_words", need, missing: need - count };
  if (!built[mode]) return { enabled: false, reason: "not_built" };
  return { enabled: true };
}
