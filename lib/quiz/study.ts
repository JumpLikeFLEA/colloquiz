/**
 * VOC-008 (docs/decisions/0342) — Study's rules, pure. A flip card shows the English phrase, then
 * the Russian; "Still learning" and "Know it" sort it, and each round repeats the cards still being
 * learned until none is. The state that outlives a reload is the word's box in 136 (0 still learning,
 * 1 and up known): the machine below holds only the round in progress.
 */
export type StudyCard = { id: string; phrase: string; translation: string; box: number };

export type StudyState = {
  /** The cards left in this round, current first. */
  queue: readonly StudyCard[];
  /** This round's "Still learning" cards: the next round. */
  retry: readonly StudyCard[];
  round: number;
  /** How many cards this round started with: the "of M" of "3 of M". */
  roundSize: number;
  flipped: boolean;
  /** Cards answered "Know it" since the deck started. */
  known: number;
  /** The deck's size at the start: the cards this session plays. */
  size: number;
  done: boolean;
};

/** A word's box after each answer: "Still learning" sets 0, "Know it" leaves a box above 0 alone (0331 section 14). */
export const LEARNING_BOX = 0;
export const KNOWN_BOX = 1;
export const boxAfter = (known: boolean, box: number): number => (known ? Math.max(box, KNOWN_BOX) : LEARNING_BOX);

/** A hash, then a sort on it: a stable seeded order that does not change when other cards leave the set. */
export function seedHash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519);
  h ^= h >>> 13;
  return h >>> 0;
}

/**
 * The seeded order (0007's rule: presentation order is a seeded shuffle, the same on a reload).
 * Keying each card on `seed:id` makes the order of the cards that remain the same whatever has left
 * the set, so a reload mid-round carries on in the same sequence.
 */
export function seededOrder<T extends { id: string }>(cards: readonly T[], seed: string): T[] {
  return cards
    .map((c) => ({ c, k: seedHash(`${seed}:${c.id}`) }))
    .sort((a, b) => a.k - b.k || (a.c.id < b.c.id ? -1 : 1))
    .map((x) => x.c);
}

/**
 * The deck a visit plays. Normally the words still being learned (box 0): a fresh word, or what a
 * reload left unfinished. `again` plays every word under the filter. A word with no translation
 * cannot be a card (the Quiz read already drops those; this is the belt).
 */
export function studyDeck(
  words: readonly { id: string; phrase: string; translation: string | null; box: number }[],
  opts: { again: boolean; seed: string },
): StudyCard[] {
  const cards = words.flatMap((w) =>
    w.translation !== null && w.translation.trim() !== "" && (opts.again || w.box === LEARNING_BOX)
      ? [{ id: w.id, phrase: w.phrase, translation: w.translation, box: w.box }]
      : [],
  );
  return seededOrder(cards, `${opts.seed}:1`);
}

export function startStudy(deck: readonly StudyCard[]): StudyState {
  return { queue: deck, retry: [], round: 1, roundSize: deck.length, flipped: false, known: 0, size: deck.length, done: deck.length === 0 };
}

export const flip = (s: StudyState): StudyState => (s.done || s.flipped || s.queue.length === 0 ? s : { ...s, flipped: true });

/** Answers the current card (only once flipped). The last card of a round starts the next round with the cards still being learned. */
export function answer(s: StudyState, known: boolean, seed: string): StudyState {
  if (s.done || !s.flipped || s.queue.length === 0) return s;
  const [card, ...rest] = s.queue;
  const retry = known ? s.retry : [...s.retry, { ...card, box: LEARNING_BOX }];
  const knownCount = s.known + (known ? 1 : 0);
  if (rest.length > 0) return { ...s, queue: rest, retry, known: knownCount, flipped: false };
  if (retry.length === 0) return { ...s, queue: [], retry: [], known: knownCount, flipped: false, done: true };
  const round = s.round + 1;
  return { ...s, queue: seededOrder(retry, `${seed}:${round}`), retry: [], round, roundSize: retry.length, known: knownCount, flipped: false };
}
