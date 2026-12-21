import { describe, expect, it } from "vitest";
import { buildMatch, finalTimeMs, formatMatchTime, initialMatch, isDone, MATCH_PAIRS, tap, type MatchState } from "./match";
import type { TestWord } from "./test";

const word = (i: number, translation = `перевод ${i}`): TestWord => ({ id: `w${i}`, phrase: `phrase ${i}`, translation, context: null });
const words = (n: number): TestWord[] => Array.from({ length: n }, (_, i) => word(i));

describe("buildMatch", () => {
  it("is null under six distinct translations, and counts translations, not words", () => {
    expect(buildMatch(words(5), "s")).toBeNull();
    const dupes = [...words(5), word(9, "перевод 0")];
    expect(buildMatch(dupes, "s")).toBeNull();
    expect(buildMatch(words(6), "s")).not.toBeNull();
  });

  it("holds six pairs, the same in both columns, each once", () => {
    const b = buildMatch(words(20), "s")!;
    expect(b.pairs).toHaveLength(MATCH_PAIRS);
    expect([...b.left].sort()).toEqual(b.pairs.map((p) => p.id).sort());
    expect([...b.right].sort()).toEqual([...b.left].sort());
  });

  it("is deterministic for a seed and differs for another", () => {
    expect(buildMatch(words(20), "a")).toEqual(buildMatch(words(20), "a"));
    const seen = new Set(["a", "b", "c", "d", "e", "f"].map((s) => buildMatch(words(20), s)!.pairs.map((p) => p.id).join()));
    expect(seen.size).toBeGreaterThan(1);
  });

  it("never lines a row up with its translation's row", () => {
    for (let i = 0; i < 300; i++) {
      const b = buildMatch(words(6), `seed-${i}`)!;
      b.left.forEach((id, row) => expect(b.right[row]).not.toBe(id));
    }
  });

  it("the columns are shuffled on their own, not one order reversed", () => {
    const orders = new Set<string>();
    for (let i = 0; i < 50; i++) {
      const b = buildMatch(words(6), `seed-${i}`)!;
      orders.add(`${b.left.join()}|${b.right.join()}`);
    }
    expect(orders.size).toBeGreaterThan(10);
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

describe("tap", () => {
  const play = (s: MatchState, ...taps: ["left" | "right", string][]) => taps.reduce((st, [side, id]) => tap(st, side, id).state, s);

  it("a left tap selects and a second left tap moves the selection for free", () => {
    const a = tap(initialMatch, "left", "w1");
    expect(a).toEqual({ state: { selected: "w1", matched: [], wrong: 0 }, result: "selected" });
    expect(tap(a.state, "left", "w2")).toEqual({ state: { selected: "w2", matched: [], wrong: 0 }, result: "selected" });
  });

  it("the right translation matches: the pair leaves play and the selection clears", () => {
    const s = play(initialMatch, ["left", "w1"]);
    expect(tap(s, "right", "w1")).toEqual({ state: { selected: null, matched: ["w1"], wrong: 0 }, result: "matched" });
  });

  it("a wrong translation costs one and clears the selection", () => {
    const s = play(initialMatch, ["left", "w1"]);
    expect(tap(s, "right", "w2")).toEqual({ state: { selected: null, matched: [], wrong: 1 }, result: "wrong" });
  });

  it("a right tap with nothing selected does nothing and costs nothing", () => {
    expect(tap(initialMatch, "right", "w1")).toEqual({ state: initialMatch, result: "ignored" });
  });

  it("a tap on a pair that has left play is ignored", () => {
    const s = play(initialMatch, ["left", "w1"], ["right", "w1"]);
    expect(tap(s, "left", "w1")).toEqual({ state: s, result: "ignored" });
    expect(tap(play(s, ["left", "w2"]), "right", "w1")).toMatchObject({ result: "ignored", state: { selected: "w2", wrong: 0 } });
  });

  it("is done when every pair has matched", () => {
    const ids = ["a", "b", "c"];
    const s = ids.reduce((st, id) => play(st, ["left", id], ["right", id]), initialMatch);
    expect(isDone(s, 3)).toBe(true);
    expect(isDone(initialMatch, 3)).toBe(false);
  });
});

describe("time", () => {
  it("adds a second per wrong tap", () => {
    expect(finalTimeMs(12_340, 0)).toBe(12_340);
    expect(finalTimeMs(12_340, 3)).toBe(15_340);
  });
  it.each([[0, "0.0 s"], [7_450, "7.4 s"], [59_999, "59.9 s"], [60_000, "1:00.0"], [65_300, "1:05.3"], [600_000, "10:00.0"]])("formats %i ms as %s", (ms, text) => {
    expect(formatMatchTime(ms)).toBe(text);
  });
});
