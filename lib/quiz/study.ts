/**
 * VOC-008 (docs/decisions/0342), redesigned by VIS-011 (0345, 0348) — Study's rules, pure. A card
 * shows the English phrase with its lesson sentence, then the Russian with a meaning and a second
 * example; "Still learning" and "Know it" sort it. Each round ends on a pause that names the cards
 * still being learned, and the next round repeats them until none is left. The state that outlives
 * a reload is the word's box in 136 (0 still learning, 1 and up known): the machine below holds only
 * the round in progress.
 */

/** The front's lesson sentence: split around the phrase when it can be marked (0336's gap rule), else plain. */
export type StudySentence = { before: string; hit: string; after: string } | { text: string };

export type StudyCard = {
  id: string;
  phrase: string;
  translation: string;
  box: number;
  /** The saved context sentence, or null: the front shows the phrase alone. */
  sentence: StudySentence | null;
  /** The pill: the lesson title, or the course name for a word with no lesson; null shows no pill. */
  source: string | null;
  /** VOC-013's meaning and second example (migration 143), each null when missing. */
  meaning: string | null;
  example: string | null;
  /** VOC-004 (144): the clip's storage key; the front shows ▶ only when it is set. */
  audioKey: string | null;
};

export type StudyState = {
  /** The cards left in this round, current first. */
  queue: readonly StudyCard[];
  /** This round's "Still learning" cards, in the order answered: the next round. */
  retry: readonly StudyCard[];
  round: number;
  /** How many cards this round started with: the "of M" of "3 of M". */
  roundSize: number;
  /** This round's answers so far, in order (true is Know it): the dots. */
  results: readonly boolean[];
  flipped: boolean;
  /** The round is over and some cards are still being learned: the pause before the next round. */
  roundOver: boolean;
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

/** A word as Study reads it: a card whose translation may still be missing. */
export type StudyWord = Omit<StudyCard, "translation"> & { translation: string | null };

/**
 * The deck a visit plays. Normally the words still being learned (box 0): a fresh word, or what a
 * reload left unfinished. `again` plays every word under the filter. A word with no translation
 * cannot be a card (the Quiz read already drops those; this is the belt).
 */
export function studyDeck(words: readonly StudyWord[], opts: { again: boolean; seed: string }): StudyCard[] {
  const cards = words.flatMap((w) =>
    w.translation !== null && w.translation.trim() !== "" && (opts.again || w.box === LEARNING_BOX) ? [{ ...w, translation: w.translation }] : [],
  );
  return seededOrder(cards, `${opts.seed}:1`);
}

export function startStudy(deck: readonly StudyCard[]): StudyState {
  return {
    queue: deck,
    retry: [],
    round: 1,
    roundSize: deck.length,
    results: [],
    flipped: false,
    roundOver: false,
    known: 0,
    size: deck.length,
    done: deck.length === 0,
  };
}

const playing = (s: StudyState): boolean => !s.done && !s.roundOver && s.queue.length > 0;

/** Turns the card over, either way (the canvas's card flips back too). */
export const flip = (s: StudyState): StudyState => (playing(s) ? { ...s, flipped: !s.flipped } : s);

/**
 * Answers the current card (only once flipped). The last card of a round ends the session when
 * every card is known, or pauses on `roundOver` with the cards still being learned in `retry`.
 */
export function answer(s: StudyState, known: boolean): StudyState {
  if (!playing(s) || !s.flipped) return s;
  const [card, ...rest] = s.queue;
  const retry = known ? s.retry : [...s.retry, { ...card, box: LEARNING_BOX }];
  const next = { ...s, queue: rest, retry, results: [...s.results, known], known: s.known + (known ? 1 : 0), flipped: false };
  if (rest.length > 0) return next;
  return retry.length === 0 ? { ...next, done: true } : { ...next, roundOver: true };
}

/** From the pause, the next round: the cards still being learned, in a new seeded order. */
export function nextRound(s: StudyState, seed: string): StudyState {
  if (!s.roundOver) return s;
  const round = s.round + 1;
  return { ...s, queue: seededOrder(s.retry, `${seed}:${round}`), retry: [], round, roundSize: s.retry.length, results: [], roundOver: false };
}
