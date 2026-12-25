import { describe, expect, it } from "vitest";
import { BONUS_POOL, bonusPool, drawWords, shuffled } from "./bonusWords";
import { seeded } from "./testRandom";

describe("bonus words", () => {
  it("keeps phrases inside the word rule with no Cyrillic", () => {
    const pool = bonusPool(
      [
        { phrase: "get lost", fitsRule: true },
        { phrase: "on purpose", fitsRule: true },
        { phrase: "a shame", fitsRule: true },
        { phrase: "привет", fitsRule: true },
        { phrase: "mixed слово", fitsRule: true },
        { phrase: "Phrases I keep forgetting when I talk about my plans", fitsRule: false },
        { phrase: "A Shame", fitsRule: true },
      ],
      seeded(1),
    );
    expect([...pool].sort()).toEqual(["a shame", "get lost", "on purpose"]);
  });

  it("hands the player at most 50, at random", () => {
    const words = Array.from({ length: 120 }, (_, i) => ({ phrase: `word ${i}`, fitsRule: true }));
    const a = bonusPool(words, seeded(1));
    const b = bonusPool(words, seeded(2));
    expect(a).toHaveLength(BONUS_POOL);
    expect(new Set(a).size).toBe(BONUS_POOL);
    expect(a).not.toEqual(b);
  });

  it("draws 3 per question, or all when there are fewer, and none from none", () => {
    const pool = ["a", "b", "c", "d", "e"];
    const d = drawWords(pool, seeded(3));
    expect(d).toHaveLength(3);
    expect(new Set(d).size).toBe(3);
    expect(d.every((w) => pool.includes(w))).toBe(true);
    expect([...drawWords(["x", "y"], seeded(1))].sort()).toEqual(["x", "y"]);
    expect(drawWords([], seeded(1))).toEqual([]);
  });

  it("shuffles without losing or adding anything", () => {
    const xs = Array.from({ length: 30 }, (_, i) => i);
    expect([...shuffled(xs, seeded(9))].sort((a, b) => a - b)).toEqual(xs);
  });
});
