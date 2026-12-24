import { normalizeSlotAnswer } from "../items/normalizeSlotAnswer";
import { shuffleForItem } from "../items/shuffle";
import { seedHash } from "./study";
import { testPool, type TestWord } from "./test";

/**
 * Dino Doors (docs/decisions/0357) — the Quiz's fourth mode, pure. A flight is six of the
 * learner's own words, one at a time: the English word on a cloud, two doors with Russian
 * translations, one right and one taken from another of the learner's words. A wrong door sends the
 * word to the end of the queue; the flight ends when every word has gone through its right door.
 * Every choice is seeded (0007), so the server's first frame and the client's agree and a reload
 * gives the same flight. Nothing here reads or writes a box, and nothing is stored.
 */
export const FLIGHT_SIZE = 6;

/** A word in a flight: its right translation and the one wrong translation it keeps for the flight. */
export type FlightWord = { id: string; phrase: string; translation: string; wrong: string };

export type Flight = { seed: string; words: FlightWord[] };

/** The top door is 0, the bottom door 1. */
export type Door = 0 | 1;

export type TranslationKind = "verb" | "adjective" | "other";

/**
 * A rough part of speech from the last word of the normalised translation (0357: no part-of-speech
 * column exists, so endings stand in for one). "verb" when, after a final ся/сь is dropped, it ends
 * in ть, ти or чь; "adjective" when it ends in ый, ий or ой; otherwise "other". An approximation,
 * not a grammar: «другой» reads as an adjective, «поехал» as "other".
 */
export function translationKind(translation: string): TranslationKind {
  const words = normalizeSlotAnswer(translation).split(" ");
  const last = (words[words.length - 1] ?? "").replace(/[^\p{L}-]+$/u, "");
  const stem = last.replace(/(ся|сь)$/u, "");
  if (/(ть|ти|чь)$/u.test(stem)) return "verb";
  if (/(ый|ий|ой)$/u.test(last)) return "adjective";
  return "other";
}

const wordCount = (translation: string): number => normalizeSlotAnswer(translation).split(" ").filter((w) => w !== "").length;

/**
 * The wrong translation for `word`, taken from the rest of `pool`: never the word's own translation,
 * nor one equal to it after `normalizeSlotAnswer`. Candidates are ranked: the same kind and the same
 * number of words first, then the same kind, then any. Within the best rank that has one, the lowest
 * `seedHash("<seed>:no:<word id>:<candidate id>")` wins. Null only when the pool has no other
 * translation.
 */
export function wrongTranslation(word: TestWord, pool: readonly TestWord[], seed: string): string | null {
  const own = normalizeSlotAnswer(word.translation);
  const others = pool.filter((o) => o.id !== word.id && normalizeSlotAnswer(o.translation) !== own && normalizeSlotAnswer(o.translation) !== "");
  if (others.length === 0) return null;
  const kind = translationKind(word.translation);
  const count = wordCount(word.translation);
  const ranks = [
    others.filter((o) => translationKind(o.translation) === kind && wordCount(o.translation) === count),
    others.filter((o) => translationKind(o.translation) === kind),
    others,
  ];
  const best = ranks.find((r) => r.length > 0) ?? others;
  let pick = best[0];
  let low = seedHash(`${seed}:no:${word.id}:${pick.id}`);
  for (const o of best.slice(1)) {
    const h = seedHash(`${seed}:no:${word.id}:${o.id}`);
    if (h < low || (h === low && o.id < pick.id)) {
      pick = o;
      low = h;
    }
  }
  return pick.translation;
}

/**
 * The flight for these words and this seed, or null under six distinct translations. The pool is
 * `testPool` (one word per distinct translation), so no two doors of a showing can read the same.
 * The six words and their order come from `shuffleForItem`; each wrong translation from the whole
 * pool, not only the six.
 */
export function buildFlight(words: readonly TestWord[], seed: string): Flight | null {
  const pool = testPool(words);
  if (pool.length < FLIGHT_SIZE) return null;
  const chosen = shuffleForItem(pool, seed, "flight").slice(0, FLIGHT_SIZE);
  const flightWords: FlightWord[] = [];
  for (const w of chosen) {
    const wrong = wrongTranslation(w, pool, seed);
    if (wrong === null) return null;
    flightWords.push({ id: w.id, phrase: w.phrase, translation: w.translation, wrong });
  }
  return { seed, words: flightWords };
}

/**
 * The right door for a showing of a word: `seedHash("<seed>:door:<word id>:<showing>") % 2`.
 * `showing` counts the word's earlier showings in this flight, so a word that comes back may move.
 */
export function rightDoor(seed: string, wordId: string, showing: number): Door {
  return (seedHash(`${seed}:door:${wordId}:${showing}`) % 2) as Door;
}

export type FlightState = {
  /** Word ids still to go through their right door, the head showing now. */
  queue: string[];
  /** Words through their right door. */
  done: number;
  /** Word ids answered wrong at least once, each once, in the order first missed. */
  missed: string[];
  /** Showings so far per word id (each answer ends one). */
  shown: Record<string, number>;
};

export function initialFlight(flight: Flight): FlightState {
  return { queue: flight.words.map((w) => w.id), done: 0, missed: [], shown: {} };
}

/** What the scene shows: the word on the cloud and the two door labels, top then bottom. */
export type Showing = { word: FlightWord; right: Door; labels: [string, string] };

export function currentShowing(flight: Flight, state: FlightState): Showing | null {
  const id = state.queue[0];
  const word = flight.words.find((w) => w.id === id);
  if (!word) return null;
  const right = rightDoor(flight.seed, word.id, state.shown[word.id] ?? 0);
  return { word, right, labels: right === 0 ? [word.translation, word.wrong] : [word.wrong, word.translation] };
}

/**
 * One answer for the word showing now. Right: the word leaves the queue and progress gains 1.
 * Wrong: the word moves to the end of the queue and joins `missed` once. Null when the flight is over.
 */
export function answer(flight: Flight, state: FlightState, door: Door): { state: FlightState; right: boolean } | null {
  const showing = currentShowing(flight, state);
  if (!showing) return null;
  const id = showing.word.id;
  const right = door === showing.right;
  const rest = state.queue.slice(1);
  const shown = { ...state.shown, [id]: (state.shown[id] ?? 0) + 1 };
  if (right) return { right, state: { ...state, queue: rest, done: state.done + 1, shown } };
  const missed = state.missed.includes(id) ? state.missed : [...state.missed, id];
  return { right, state: { queue: [...rest, id], done: state.done, missed, shown } };
}

export const flightOver = (state: FlightState): boolean => state.queue.length === 0;

/** Words through their right door on the first try. */
export const firstTry = (flight: Flight, state: FlightState): number => Math.max(0, flight.words.length - state.missed.length);

/** The missed English phrases, in the order they were first missed. */
export function lookAgain(flight: Flight, state: FlightState): string[] {
  const phrase = new Map(flight.words.map((w) => [w.id, w.phrase]));
  return state.missed.flatMap((id) => {
    const p = phrase.get(id);
    return p === undefined ? [] : [p];
  });
}

/**
 * The owner's timeline, in ms from the tap (0357). Right: `go` at once, `in` at 620, the next word
 * at 1350. Wrong: `go` at once towards the tapped door, `back` at 520, through the right door at
 * 1900, `in` at 2520, the next word at 3300. A new word starts `off` and turns `ask` 60 ms later.
 */
export const DOORS_TIMELINE = {
  right: { go: 0, in: 620, next: 1350 },
  wrong: { go: 0, back: 520, through: 1900, in: 2520, next: 3300 },
  ask: 60,
} as const;

export type TextStep = "l" | "m" | "s" | "xs";

/**
 * The size step for the cloud word or a door label, by its length (0357, "Long text"): the longer
 * of its total length and its longest single word, so a long word steps down as a long phrase does.
 * The sizes themselves are CSS (app/globals.css, "Dino Doors"), each step's floor at least 12px on
 * the cloud and 11px on a door. Thresholds are set on the quiz fixture's longest cases: a
 * 40-character phrase (the word rule's limit) and a 100-character translation (the column's).
 */
export function textStep(text: string, place: "cloud" | "door"): TextStep {
  const t = text.trim();
  const longestWord = t.split(/\s+/).reduce((n, w) => Math.max(n, w.length), 0);
  const [m, s, xs] = place === "cloud" ? [12, 22, 32] : [14, 28, 56];
  const [wm, ws, wxs] = place === "cloud" ? [9, 12, 15] : [10, 12, 15];
  if (t.length > xs || longestWord > wxs) return "xs";
  if (t.length > s || longestWord > ws) return "s";
  if (t.length > m || longestWord > wm) return "m";
  return "l";
}
