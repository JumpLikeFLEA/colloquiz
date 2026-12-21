import { shuffleForItem } from "../items/shuffle";
import { testPool, type TestWord } from "./test";

/**
 * VOC-010 (docs/decisions/0344, rules from 0336) — Match, pure. Six English–Russian pairs from the
 * learner's own words in two columns: English left, Russian right, each column shuffled on its own
 * from the one seed (0007, `lib/items/shuffle.ts`, the only item code Match reuses, 0331). The
 * game is a tap on the left, then a tap on the right; nothing here reads or writes a box.
 */
export const MATCH_PAIRS = 6;
export const WRONG_PENALTY_MS = 1000;

export type MatchPair = { id: string; phrase: string; translation: string };
export type MatchBoard = {
  pairs: MatchPair[];
  /** Pair ids, top to bottom, in the left (English) column. */
  left: string[];
  /** Pair ids, top to bottom, in the right (Russian) column. */
  right: string[];
};

/**
 * The round for these words and this seed, or null under six distinct translations. The pool keeps
 * one word per distinct translation (`testPool`), so two words with the same translation never share
 * a round. The right column is shuffled on its own and then re-drawn until no row holds the same pair
 * as the left's row, so a word's row never gives away its translation's row.
 */
export function buildMatch(words: readonly TestWord[], seed: string): MatchBoard | null {
  const pool = testPool(words);
  if (pool.length < MATCH_PAIRS) return null;
  const pairs = shuffleForItem(pool, seed, "pick")
    .slice(0, MATCH_PAIRS)
    .map((w) => ({ id: w.id, phrase: w.phrase, translation: w.translation }));
  const ids = pairs.map((p) => p.id);
  const left = shuffleForItem(ids, seed, "left");
  let right = shuffleForItem(ids, seed, "right");
  for (let salt = 1; right.some((id, i) => id === left[i]) && salt <= 20; salt++) right = shuffleForItem(ids, seed, `right:${salt}`);
  // A seed that still lines a row up (vanishingly unlikely) is rotated by one, which cannot.
  if (right.some((id, i) => id === left[i])) right = [...right.slice(1), right[0]];
  return { pairs, left, right };
}

export type MatchState = {
  /** The selected word on the left, or null. */
  selected: string | null;
  /** Pairs that have left play, in the order they were matched. */
  matched: string[];
  /** Wrong right-hand taps so far; each one adds `WRONG_PENALTY_MS`. */
  wrong: number;
};

export const initialMatch: MatchState = { selected: null, matched: [], wrong: 0 };

/** What a tap did, so the player can say it (the verdict is announced, never colour alone). */
export type TapResult = "selected" | "matched" | "wrong" | "ignored";

/**
 * One tap. A left tap selects (a second left tap moves the selection, no penalty). A right tap with
 * a word selected matches, or is wrong (+1 s, the selection clears). A right tap with nothing
 * selected, and a tap on a pair that has left play, do nothing and cost nothing (0336).
 */
export function tap(state: MatchState, side: "left" | "right", id: string): { state: MatchState; result: TapResult } {
  if (state.matched.includes(id)) return { state, result: "ignored" };
  if (side === "left") return { state: { ...state, selected: id }, result: "selected" };
  if (state.selected === null) return { state, result: "ignored" };
  if (state.selected === id) return { state: { ...state, selected: null, matched: [...state.matched, id] }, result: "matched" };
  return { state: { ...state, selected: null, wrong: state.wrong + 1 }, result: "wrong" };
}

export const isDone = (state: MatchState, pairs: number = MATCH_PAIRS): boolean => state.matched.length >= pairs;

/** The score: the elapsed time plus a second per wrong tap. */
export const finalTimeMs = (elapsedMs: number, wrong: number): number => Math.max(0, Math.round(elapsedMs)) + wrong * WRONG_PENALTY_MS;

/** `7.4 s`, then `1:05.3` from a minute. Tenths are truncated, so a shown best is never slower than the real one. */
export function formatMatchTime(ms: number): string {
  const tenths = Math.floor(Math.max(0, ms) / 100);
  const minutes = Math.floor(tenths / 600);
  const rest = (tenths % 600) / 10;
  return minutes === 0 ? `${rest.toFixed(1)} s` : `${minutes}:${rest.toFixed(1).padStart(4, "0")}`;
}
