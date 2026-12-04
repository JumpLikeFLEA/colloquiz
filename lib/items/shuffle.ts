function hashSeed(s: string): number {
  let h = 1779033703 ^ s.length;
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return (h ^ (h >>> 16)) >>> 0;
}

function mulberry32(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Shuffles `options` deterministically using `seed`.
 * Use seed = `${quizId}:${questionId}` for per-question, per-quiz stability.
 */
function shuffleSeeded<T>(options: T[], seed: string): T[] {
  if (options.length <= 1) return options.slice();
  const rand = mulberry32(hashSeed(seed));
  const arr = options.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Seeded shuffling for item PRESENTATION — option order, pair order, and the
 * initial scramble for ordering items. Carries its own copy of the seeded PRNG (hash + mulberry32), so the
 * lesson player does not depend on the frozen quiz library
 * lib/shuffleOptions.ts (docs/decisions/0289, superseding 0007's reuse
 * clause). Output is identical, pinned by shuffleGolden.test.ts.
 *
 * Seed convention: ONE SEED PER ATTEMPT + ITEM (`${attemptId}:${itemId}`).
 * attemptId scopes it per learner-attempt, not per learner or per lesson —
 * re-rendering the same item mid-attempt (navigating back and forth, a
 * remount) reproduces the same scramble, but a fresh attempt (a retry) gets
 * a new attemptId and therefore a new scramble.
 *
 * These functions only ever touch PRESENTATION order. Scoring
 * (ItemTypeModule.score in lib/items/types.ts) takes the unshuffled `item`
 * and a `response` that must reference item identity (ids), never array
 * position — see the "no scoring depends on presentation order" test below
 * for the concrete shape that invariant takes.
 */
export function itemShuffleSeed(attemptId: string, itemId: string): string {
  return `${attemptId}:${itemId}`;
}

/**
 * Shuffle options/pairs for presentation (selection choices, matching
 * pairs). Thin wrapper so every item type shares one PRNG and one seed
 * convention instead of each re-deriving its own seed string.
 */
export function shuffleForItem<T>(options: T[], attemptId: string, itemId: string): T[] {
  return shuffleSeeded(options, itemShuffleSeed(attemptId, itemId));
}

function isIdentityOrder(indices: readonly number[]): boolean {
  return indices.every((v, i) => v === i);
}

/**
 * Shuffle an ordering item's N elements for presentation, returning a
 * permutation of INDICES [0..n-1] — not the elements themselves — so items
 * whose displayed values repeat (e.g. two identical words in a sequencing
 * exercise) are still distinguished by position, not value equality. The
 * caller renders `elements[shuffled[i]]` at presented slot `i`.
 *
 * THE GUARANTEE: the result is never the identity permutation, i.e. never
 * the authored (correct) order. A naive shuffle lands on identity with
 * probability 1/n!, which is 50% for a 2-element item — a coin flip giving
 * away the answer. If the underlying shuffle happens to produce identity,
 * swap the first two presented slots: identity has them strictly ascending
 * and distinct, so the swap always differs from identity, requires no
 * reshuffle loop (bounded, still deterministic per seed), and is only ever
 * applied in the identity case so it doesn't bias the distribution for n>=3
 * beyond avoiding the one forbidden outcome.
 */
export function shuffleOrderingIndices(n: number, attemptId: string, itemId: string): number[] {
  const identity = Array.from({ length: n }, (_, i) => i);
  if (n <= 1) return identity;
  const shuffled = shuffleSeeded(identity, itemShuffleSeed(attemptId, itemId));
  if (!isIdentityOrder(shuffled)) return shuffled;
  const fixed = shuffled.slice();
  [fixed[0], fixed[1]] = [fixed[1], fixed[0]];
  return fixed;
}
