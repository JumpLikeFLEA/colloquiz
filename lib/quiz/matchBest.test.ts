import { describe, expect, it } from "vitest";
import { bestFilterKey, MATCH_BEST_KEY, parseBests, readBest, recordBest, type BestBackend } from "./matchBest";

function memory(initial?: Record<string, string>): BestBackend & { store: Record<string, string> } {
  const store = { ...initial };
  return { store, getItem: (k) => store[k] ?? null, setItem: (k, v) => void (store[k] = v) };
}
const throwing: BestBackend = {
  getItem: () => {
    throw new Error("storage disabled");
  },
  setItem: () => {
    throw new Error("quota exceeded");
  },
};

describe("matchBest", () => {
  it("keys All courses as `all` and a course by its id", () => {
    expect(bestFilterKey(null)).toBe("all");
    expect(bestFilterKey("c1")).toBe("c1");
  });

  it("records a first time, then only a faster one, per filter", () => {
    const b = memory();
    expect(readBest(null, b)).toBeNull();
    expect(recordBest(null, 30_000, b)).toBe(true);
    expect(recordBest(null, 30_000, b)).toBe(false);
    expect(recordBest(null, 31_000, b)).toBe(false);
    expect(readBest(null, b)).toBe(30_000);
    expect(recordBest(null, 25_500, b)).toBe(true);
    expect(readBest(null, b)).toBe(25_500);
    expect(readBest("c1", b)).toBeNull();
    expect(recordBest("c1", 40_000, b)).toBe(true);
    expect(readBest(null, b)).toBe(25_500);
    expect(JSON.parse(b.store[MATCH_BEST_KEY])).toEqual({ version: 1, best: { all: 25_500, c1: 40_000 } });
  });

  it("never throws on a blocked, absent or corrupted store", () => {
    expect(readBest(null, throwing)).toBeNull();
    expect(recordBest(null, 1000, throwing)).toBe(false);
    expect(readBest(null, null)).toBeNull();
    expect(recordBest(null, 1000, null)).toBe(false);
    expect(readBest(null)).toBeNull(); // no window under vitest's node environment
    for (const raw of ["not json", "null", "[]", '{"version":2,"best":{"all":5}}', '{"version":1,"best":[1]}', '{"version":1}', ""]) {
      expect(parseBests(raw)).toEqual({});
    }
  });

  it("starts over from a corrupted store instead of failing, and skips a bad entry", () => {
    const b = memory({ [MATCH_BEST_KEY]: "{broken" });
    expect(recordBest(null, 9000, b)).toBe(true);
    expect(readBest(null, b)).toBe(9000);
    expect(parseBests('{"version":1,"best":{"a":5,"b":"x","c":-1,"d":null}}')).toEqual({ a: 5 });
  });

  it("refuses a time that is not a positive number", () => {
    const b = memory();
    for (const ms of [0, -5, NaN, Infinity]) expect(recordBest(null, ms, b)).toBe(false);
    expect(b.store).toEqual({});
  });
});
