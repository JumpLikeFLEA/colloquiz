import type { KtQuestion, KtType } from "./levels";

/**
 * Keep Talking's question picker (docs/decisions/0366; the owner's rules in
 * docs/design/keep-talking/keep-talking.md, "Choosing a question"). Pure: the random source is
 * injected, so every rule is tested with a seeded one.
 */

/** What the picker remembers for one level: the ids given this cycle, and the last one given. */
export type LevelProgress = { used: string[]; lastId: string | null; lastType: KtType | null };

export const EMPTY_LEVEL_PROGRESS: LevelProgress = { used: [], lastId: null, lastType: null };

/**
 * One pick from `pool` (one level's questions).
 *  1. The bag is the questions not used yet. When it is empty the used list resets, and the bag is
 *     every question except the last one given.
 *  2. If a type other than the last type makes up more than half of the bag, take that type, so it
 *     does not pile up at the end of the cycle.
 *  3. Otherwise take a question whose type differs from the last one, or any question if none does.
 *  4. The pick goes on the used list at once, so "Another question" counts the skipped one as used.
 *
 * Rules 2 and 3 together never give the same type twice in a row with the owner's 8/8/9/8/9/8 mix:
 * while the last type holds at most half of the bag (rounded down) and no type more than half
 * (rounded up), each pick keeps both bounds (the proof is in docs/decisions/0366, Decision 3), and a
 * new cycle of 49 starts inside them. Returns null only for an empty pool.
 */
export function pickQuestion(
  pool: readonly KtQuestion[],
  progress: LevelProgress,
  random: () => number,
): { question: KtQuestion; progress: LevelProgress } | null {
  if (pool.length === 0) return null;
  const used = new Set(progress.used);
  let bag = pool.filter((q) => !used.has(q.id));
  let usedList = progress.used;
  if (bag.length === 0) {
    usedList = [];
    bag = pool.filter((q) => q.id !== progress.lastId);
    // A one-question pool has nothing else to give.
    if (bag.length === 0) bag = [...pool];
  }

  const counts = new Map<KtType, number>();
  for (const q of bag) counts.set(q.type, (counts.get(q.type) ?? 0) + 1);
  let heavy: KtType | null = null;
  for (const [type, n] of counts) {
    if (type !== progress.lastType && n * 2 > bag.length) heavy = type;
  }
  const other = bag.filter((q) => q.type !== progress.lastType);
  const from = heavy !== null ? bag.filter((q) => q.type === heavy) : other.length > 0 ? other : bag;
  const question = from[Math.min(from.length - 1, Math.floor(random() * from.length))];
  return {
    question,
    progress: { used: [...usedList, question.id], lastId: question.id, lastType: question.type },
  };
}
