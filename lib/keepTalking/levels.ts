/**
 * Keep Talking's levels and question types (docs/decisions/0366; the owner's
 * docs/design/keep-talking/keep-talking.md). Pure and tiny, so the client player imports it; the
 * 250 questions themselves live in ./questions.ts, which only the server page imports.
 */

/** The five levels, in the level control's order. Every level has up to 90 seconds to talk. */
export const KT_LEVELS = ["A2", "B1", "B1+", "B2", "C1"] as const;
export type KtLevel = (typeof KT_LEVELS)[number];

/** The six kinds of question; per level 8 life, 8 story, 9 opinion, 8 choose, 9 imagine, 8 explain. */
export const KT_TYPES = ["life", "story", "opinion", "choose", "imagine", "explain"] as const;
export type KtType = (typeof KT_TYPES)[number];

export type KtQuestion = { id: string; level: KtLevel; type: KtType; text: string };

/** Each level's id prefix: `a2-01` … `c1-50`, with `b1plus-NN` for B1+. Ids never change. */
export const KT_ID_PREFIX: Record<KtLevel, string> = { A2: "a2", B1: "b1", "B1+": "b1plus", B2: "b2", C1: "c1" };

/** Above this many characters a question uses the cloud's smaller size (the mock-up's `long`). */
export const KT_LONG_QUESTION = 52;

/** The level the game starts on when nothing else is known. */
export const KT_DEFAULT_LEVEL: KtLevel = "B1";

export function isKtLevel(x: unknown): x is KtLevel {
  return typeof x === "string" && (KT_LEVELS as readonly string[]).includes(x);
}

export function isKtType(x: unknown): x is KtType {
  return typeof x === "string" && (KT_TYPES as readonly string[]).includes(x);
}

/**
 * A course's level (`courses.level`, A1 to C2, migration 042) on the game's list: A1 becomes A2 and
 * C2 becomes C1, the rest map to themselves. Anything else is null.
 */
export function levelFromCourse(level: string | null | undefined): KtLevel | null {
  switch (level) {
    case "A1":
    case "A2":
      return "A2";
    case "B1":
      return "B1";
    case "B2":
      return "B2";
    case "C1":
    case "C2":
      return "C1";
    default:
      return null;
  }
}

/** The first selection: the last pick saved on the device, else the course opened last, else B1. */
export function initialLevel(saved: KtLevel | null, courseLevel: string | null): KtLevel {
  return saved ?? levelFromCourse(courseLevel) ?? KT_DEFAULT_LEVEL;
}
