import { describe, expect, it } from "vitest";
import { buildMatch, firstTryCount, initialMatch, isDone, lookAgain, MATCH_PAIRS, parseTile, pick, tileKey, type MatchState, type TileKey } from "./match";
import type { TestWord } from "./test";

const word = (i: number, translation = `перевод ${i}`): TestWord => ({ id: `w${i}`, phrase: `phrase ${i}`, translation, context: null });
const words = (n: number): TestWord[] => Array.from({ length: n }, (_, i) => word(i));
const en = (id: string): TileKey => tileKey("en", id);
const ru = (id: string): TileKey => tileKey("ru", id);

describe("buildMatch", () => {
  it("is null under six distinct translations, and counts translations, not words", () => {
    expect(buildMatch(words(5), "s")).toBeNull();
    const dupes = [...words(5), word(9, "перевод 0")];
    expect(buildMatch(dupes, "s")).toBeNull();
    expect(buildMatch(words(6), "s")).not.toBeNull();
  });

  it("holds six pairs and twelve tiles: each pair's English and Russian once", () => {
    const b = buildMatch(words(20), "s")!;
    expect(b.pairs).toHaveLength(MATCH_PAIRS);
    expect(b.tiles).toHaveLength(2 * MATCH_PAIRS);
    const expected = b.pairs.flatMap((p) => [en(p.id), ru(p.id)]).sort();
    expect([...b.tiles].sort()).toEqual(expected);
  });

  it("is deterministic for a seed: the same pairs and the same grid", () => {
    expect(buildMatch(words(20), "a")).toEqual(buildMatch(words(20), "a"));
  });

  it("another seed draws other pairs and another grid", () => {
    const picks = new Set(["a", "b", "c", "d", "e", "f"].map((s) => buildMatch(words(20), s)!.pairs.map((p) => p.id).join()));
    expect(picks.size).toBeGreaterThan(1);
    const grids = new Set(Array.from({ length: 50 }, (_, i) => buildMatch(words(6), `seed-${i}`)!.tiles.join()));
    expect(grids.size).toBeGreaterThan(10);
  });

  it("mixes the sides: the grid is not six English tiles then six Russian ones", () => {
    let mixed = 0;
    for (let i = 0; i < 50; i++) {
      const sides = buildMatch(words(6), `seed-${i}`)!.tiles.slice(0, 6).map((t) => parseTile(t).side);
      if (new Set(sides).size === 2) mixed++;
    }
    expect(mixed).toBeGreaterThan(40);
  });

  it("two words with one translation never share a round", () => {
    const pool = [...words(12), word(50, "перевод 3"), word(51, "ПЕРЕВОД 4 ")];
    for (let i = 0; i < 100; i++) {
      const b = buildMatch(pool, `seed-${i}`)!;
      const t = b.pairs.map((p) => p.translation.trim().toLowerCase());
      expect(new Set(t).size).toBe(t.length);
    }
  });
});

describe("tileKey and parseTile", () => {
  it("round-trip an id that holds a colon", () => {
    expect(parseTile(tileKey("ru", "a:b"))).toEqual({ side: "ru", pair: "a:b" });
    expect(parseTile(tileKey("en", "w1"))).toEqual({ side: "en", pair: "w1" });
  });
});

describe("pick", () => {
  const play = (s: MatchState, ...taps: TileKey[]) => taps.reduce((st, t) => pick(st, t).state, s);

  it("either side may come first", () => {
    expect(pick(initialMatch, en("w1"))).toEqual({ state: { ...initialMatch, selected: en("w1") }, result: "selected" });
    expect(pick(initialMatch, ru("w1"))).toEqual({ state: { ...initialMatch, selected: ru("w1") }, result: "selected" });
    expect(pick(play(initialMatch, ru("w1")), en("w1"))).toEqual({ state: { selected: null, matched: ["w1"], missed: [] }, result: "matched" });
  });

  it("a tap on the same side moves the selection, and costs nothing", () => {
    expect(pick(play(initialMatch, en("w1")), en("w2"))).toEqual({ state: { ...initialMatch, selected: en("w2") }, result: "selected" });
    expect(pick(play(initialMatch, ru("w1")), ru("w2"))).toEqual({ state: { ...initialMatch, selected: ru("w2") }, result: "selected" });
  });

  it("a tap on the selected tile clears it", () => {
    expect(pick(play(initialMatch, en("w1")), en("w1"))).toEqual({ state: initialMatch, result: "cleared" });
  });

  it("the right pair leaves play and the selection clears", () => {
    expect(pick(play(initialMatch, en("w1")), ru("w1"))).toEqual({ state: { selected: null, matched: ["w1"], missed: [] }, result: "matched" });
  });

  it("a wrong pair clears the selection and counts the ENGLISH word as missed, whichever came first", () => {
    expect(pick(play(initialMatch, en("w1")), ru("w2"))).toEqual({ state: { selected: null, matched: [], missed: ["w1"] }, result: "wrong" });
    expect(pick(play(initialMatch, ru("w2")), en("w1"))).toEqual({ state: { selected: null, matched: [], missed: ["w1"] }, result: "wrong" });
  });

  it("an English word counts once, however many wrong taps follow", () => {
    const s = play(initialMatch, en("w1"), ru("w2"), en("w1"), ru("w3"), ru("w4"), en("w1"));
    expect(s.missed).toEqual(["w1"]);
    expect(play(s, en("w2"), ru("w1")).missed).toEqual(["w1", "w2"]);
  });

  it("a tap on a pair that has left play is ignored, and keeps the selection", () => {
    const s = play(initialMatch, en("w1"), ru("w1"));
    expect(pick(s, en("w1"))).toEqual({ state: s, result: "ignored" });
    const sel = play(s, en("w2"));
    expect(pick(sel, ru("w1"))).toEqual({ state: sel, result: "ignored" });
  });

  it("is done when every pair is found", () => {
    const ids = ["a", "b", "c"];
    const s = ids.reduce((st, id) => play(st, en(id), ru(id)), initialMatch);
    expect(isDone(s, 3)).toBe(true);
    expect(isDone(initialMatch, 3)).toBe(false);
  });
});

describe("the end", () => {
  const board = buildMatch(words(6), "end")!;
  const [a, b, c] = board.pairs;

  it("all six on the first try with no wrong pair", () => {
    const s = board.pairs.reduce((st, p) => pick(pick(st, ru(p.id)).state, en(p.id)).state, initialMatch);
    expect(firstTryCount(s)).toBe(6);
    expect(lookAgain(board, s)).toEqual([]);
  });

  it("K of 6 counts missed English words, and lists them in the order first missed", () => {
    let s = pick(pick(initialMatch, ru(a.id)).state, en(b.id)).state; // b's English missed
    s = pick(pick(s, en(c.id)).state, ru(a.id)).state; // c's English missed
    s = pick(pick(s, en(b.id)).state, ru(c.id)).state; // b again: still once
    expect(firstTryCount(s)).toBe(4);
    expect(lookAgain(board, s)).toEqual([b.phrase, c.phrase]);
  });
});
