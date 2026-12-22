import { shuffleForItem } from "../items/shuffle";
import { testPool, type TestWord } from "./test";

/**
 * VIS-010 (docs/decisions/0347, the redesign of 0345; supersedes VOC-010's two columns, 0344) —
 * Match, pure. Six English–Russian pairs from the learner's own words, as ONE grid of twelve
 * shuffled tiles: English and Russian mixed, told apart by colour on screen. Every choice is seeded
 * (0007, `lib/items/shuffle.ts`, the only item code Match reuses, 0331). No clock and no best: the
 * round ends with how many pairs were found on the first try. Nothing here reads or writes a box.
 */
export const MATCH_PAIRS = 6;

export type MatchPair = { id: string; phrase: string; translation: string };
export type MatchSide = "en" | "ru";
/** A tile: `en:<pair id>` (the phrase) or `ru:<pair id>` (its translation). */
export type TileKey = `${MatchSide}:${string}`;

export type MatchBoard = {
  pairs: MatchPair[];
  /** The twelve tiles in grid order, left to right, top to bottom. */
  tiles: TileKey[];
};

export const tileKey = (side: MatchSide, pairId: string): TileKey => `${side}:${pairId}`;

export function parseTile(tile: TileKey): { side: MatchSide; pair: string } {
  return { side: tile.startsWith("en:") ? "en" : "ru", pair: tile.slice(3) };
}

/**
 * The round for these words and this seed, or null under six distinct translations. The pool keeps
 * one word per distinct translation (`testPool`), so two words with the same translation never share
 * a round (the VOC-010 rule, kept). The six pairs and the order of the twelve tiles are both seeded.
 */
export function buildMatch(words: readonly TestWord[], seed: string): MatchBoard | null {
  const pool = testPool(words);
  if (pool.length < MATCH_PAIRS) return null;
  const pairs = shuffleForItem(pool, seed, "pick")
    .slice(0, MATCH_PAIRS)
    .map((w) => ({ id: w.id, phrase: w.phrase, translation: w.translation }));
  const tiles = shuffleForItem(
    pairs.flatMap((p) => [tileKey("en", p.id), tileKey("ru", p.id)]),
    seed,
    "grid",
  );
  return { pairs, tiles };
}

export type MatchState = {
  /** The selected tile, or null. */
  selected: TileKey | null;
  /** Pair ids found, in the order they were found. */
  matched: string[];
  /** Pair ids whose English word was in a wrong pair, each once, in the order first missed. */
  missed: string[];
};

export const initialMatch: MatchState = { selected: null, matched: [], missed: [] };

/** What a tap did, so the player can show and say it (the verdict is announced, never colour alone). */
export type PickResult = "selected" | "cleared" | "matched" | "wrong" | "ignored";

/**
 * One tap (0345, the canvas's rules). Either side may come first. With nothing selected, a tap
 * selects. A tap on the selected tile clears it. A tap on the same side moves the selection. A tap
 * on the other side either finds the pair (it leaves play) or misses: the selection clears and the
 * ENGLISH tile of the two counts its pair as missed, once however many wrong taps follow. A tap on a
 * tile whose pair has left play does nothing.
 */
export function pick(state: MatchState, tile: TileKey): { state: MatchState; result: PickResult } {
  const t = parseTile(tile);
  if (state.matched.includes(t.pair)) return { state, result: "ignored" };
  if (state.selected === null) return { state: { ...state, selected: tile }, result: "selected" };
  if (state.selected === tile) return { state: { ...state, selected: null }, result: "cleared" };
  const s = parseTile(state.selected);
  if (s.side === t.side) return { state: { ...state, selected: tile }, result: "selected" };
  if (s.pair === t.pair) return { state: { ...state, selected: null, matched: [...state.matched, t.pair] }, result: "matched" };
  const english = s.side === "en" ? s.pair : t.pair;
  const missed = state.missed.includes(english) ? state.missed : [...state.missed, english];
  return { state: { ...state, selected: null, missed }, result: "wrong" };
}

export const isDone = (state: MatchState, pairs: number = MATCH_PAIRS): boolean => state.matched.length >= pairs;

/** Pairs found without their English word ever being in a wrong pair. */
export const firstTryCount = (state: MatchState, pairs: number = MATCH_PAIRS): number => Math.max(0, pairs - state.missed.length);

/** The English words to look at again, in the order they were first missed. */
export function lookAgain(board: MatchBoard, state: MatchState): string[] {
  const phrase = new Map(board.pairs.map((p) => [p.id, p.phrase]));
  return state.missed.map((id) => phrase.get(id)).filter((p): p is string => p !== undefined);
}
