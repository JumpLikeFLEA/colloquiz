import { describe, expect, it } from "vitest";
import { shuffleForItem, shuffleOrderingIndices } from "./shuffle";

// Golden values printed from the code before lib/items/ stopped importing
// lib/shuffleOptions.ts (OPS-048, docs/decisions/0289). A learner's scramble
// for the same attemptId and item must not change.
const LIST = ["a", "b", "c", "d", "e", "f", "g"];
const GOLDEN: Array<{ attempt: string; item: string; list: string[]; order: number[] }> = [
  { attempt: "attempt-1", item: "item-1", list: ["e", "c", "g", "b", "a", "f", "d"], order: [2, 5, 1, 0, 4, 3] },
  { attempt: "b7e1c0de-0000-4000-8000-000000000042", item: "sel-xyz", list: ["a", "g", "b", "f", "c", "d", "e"], order: [0, 1, 4, 2, 5, 3] },
  { attempt: "", item: "i", list: ["e", "f", "c", "g", "a", "d", "b"], order: [3, 4, 5, 0, 2, 1] },
];

describe("shuffle golden values", () => {
  for (const g of GOLDEN) {
    it(`seed "${g.attempt}:${g.item}"`, () => {
      expect(shuffleForItem(LIST, g.attempt, g.item)).toEqual(g.list);
      expect(shuffleOrderingIndices(6, g.attempt, g.item)).toEqual(g.order);
    });
  }
});
