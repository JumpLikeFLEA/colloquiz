import { describe, expect, it } from "vitest";
import { normalizeSlotAnswer } from "../items/slots";
import { buildTest, gapSplit, testMix, testPool, typedIsRight, type TestQuestion, type TestWord } from "./test";

const word = (i: number, context: string | null = null, phrase = `phrase ${i}`): TestWord => ({ id: `w${i}`, phrase, translation: `перевод ${i}`, context });
const withSentences = (count: number): TestWord[] => Array.from({ length: count }, (_, i) => word(i, `I said phrase ${i} to her.`));
const noSentences = (count: number): TestWord[] => Array.from({ length: count }, (_, i) => word(i));
const kinds = (qs: TestQuestion[]) => ({
  pick: qs.filter((q) => q.kind === "pick").length,
  typing: qs.filter((q) => q.kind === "gap" || q.kind === "type").length,
  tf: qs.filter((q) => q.kind === "tf").length,
});
const wordOf = (q: TestQuestion) => q.id.split(":")[1];

describe("testMix", () => {
  // k = floor(n / 3): the card's own examples say 5 is 2 / 2 / 1, which floor does not give (docs/decisions/0343).
  it.each([[10, 4, 3, 3], [5, 3, 1, 1], [4, 2, 1, 1], [3, 1, 1, 1], [2, 2, 0, 0], [1, 1, 0, 0]])("n = %i is pick %i, type %i, tf %i", (n, pick, type, tf) => {
    expect(testMix(n)).toEqual({ pick, type, tf });
  });
  it("the three counts add up to n", () => {
    for (let n = 1; n <= 10; n++) expect(Object.values(testMix(n)).reduce((a, b) => a + b, 0)).toBe(n);
  });
});

describe("buildTest mix", () => {
  it.each([[4, 1, 1, 2], [5, 1, 1, 3], [10, 3, 3, 4]])("n = %i gives type %i, tf %i, pick %i", (n, type, tf, pick) => {
    const qs = buildTest(withSentences(n), "s");
    expect(qs).toHaveLength(n);
    expect(kinds(qs)).toEqual({ pick, typing: type, tf });
  });

  it("caps at ten from a larger pool", () => {
    expect(buildTest(withSentences(30), "s")).toHaveLength(10);
  });

  it("never repeats a word", () => {
    for (const seed of ["a", "b", "c", "d", "e"]) {
      const ids = buildTest(withSentences(25), seed).map(wordOf);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("is the same test for the same seed and a different one for another", () => {
    const w = withSentences(25);
    expect(buildTest(w, "x")).toEqual(buildTest(w, "x"));
    expect(buildTest(w, "x").map((q) => q.id)).not.toEqual(buildTest(w, "y").map((q) => q.id));
  });

  it("is not grouped by kind", () => {
    const order = buildTest(withSentences(10), "s").map((q) => q.kind);
    const grouped = [...order].sort().join() === order.join();
    expect(grouped).toBe(false);
  });

  it("uses one question per distinct translation: two words with one translation are one", () => {
    const dup = [word(1), { ...word(2), translation: "  ПЕРЕВОД 1. " }, word(3), word(4), word(5)];
    expect(testPool(dup).map((w) => w.id)).toEqual(["w1", "w3", "w4", "w5"]);
    expect(buildTest(dup, "s")).toHaveLength(4);
  });
});

describe("pick questions", () => {
  it("offers the right answer once among four, wrong ones from the learner's other words, never sharing its translation", () => {
    const w = withSentences(12);
    for (const q of buildTest(w, "s").filter((x) => x.kind === "pick")) {
      expect(q.options).toHaveLength(4);
      expect(q.options.filter((o) => o === q.answer)).toHaveLength(1);
      expect(new Set(q.options.map(normalizeSlotAnswer)).size).toBe(4);
      const texts = new Set(w.flatMap((x) => [x.phrase, x.translation]));
      for (const o of q.options) expect(texts.has(o)).toBe(true);
    }
  });

  it("splits the directions as evenly as the count allows, either way for an odd count", () => {
    for (const seed of ["a", "b", "c", "d", "e", "f", "g", "h"]) {
      const picks = buildTest(withSentences(10), seed).filter((q) => q.kind === "pick");
      const enRu = picks.filter((q) => q.direction === "en_ru").length;
      expect(picks).toHaveLength(4);
      expect(enRu).toBe(2);
      const five = buildTest(withSentences(7), seed).filter((q) => q.kind === "pick");
      expect(five).toHaveLength(3);
      expect([1, 2]).toContain(five.filter((q) => q.direction === "en_ru").length);
    }
  });

  it("gives the extra direction to each side across seeds", () => {
    const sides = new Set<number>();
    for (let i = 0; i < 40; i++) sides.add(buildTest(withSentences(7), `s${i}`).filter((q) => q.kind === "pick" && q.direction === "en_ru").length);
    expect([...sides].sort()).toEqual([1, 2]);
  });

  it("shows the translation as the prompt and offers phrases in ru_en", () => {
    const q = buildTest(withSentences(10), "s").flatMap((x) => (x.kind === "pick" && x.direction === "ru_en" ? [x] : []))[0];
    expect(q.prompt.startsWith("перевод")).toBe(true);
    expect(q.answer.startsWith("phrase")).toBe(true);
  });
});

describe("true or false", () => {
  it("makes half the statements false: floor or ceil of k / 2, the seed deciding", () => {
    const counts = new Set<number>();
    for (let i = 0; i < 40; i++) {
      const tf = buildTest(withSentences(10), `s${i}`).flatMap((q) => (q.kind === "tf" ? [q] : []));
      expect(tf).toHaveLength(3);
      counts.add(tf.filter((q) => !q.truth).length);
    }
    expect([...counts].sort()).toEqual([1, 2]);
    for (let i = 0; i < 10; i++) {
      const even = buildTest(withSentences(12), `e${i}`).flatMap((q) => (q.kind === "tf" ? [q] : []));
      expect(even).toHaveLength(3);
    }
  });

  it("an even k has exactly k / 2 false", () => {
    const tf = buildTest(withSentences(6), "s").flatMap((q) => (q.kind === "tf" ? [q] : []));
    expect(tf).toHaveLength(2);
    expect(tf.filter((q) => !q.truth)).toHaveLength(1);
  });

  it("a false statement never equals the truth after normalisation, and a true one is the truth", () => {
    for (let i = 0; i < 30; i++) {
      for (const q of buildTest(withSentences(10), `s${i}`)) {
        if (q.kind !== "tf") continue;
        const same = normalizeSlotAnswer(q.shown) === normalizeSlotAnswer(q.translation);
        expect(same).toBe(q.truth);
      }
    }
  });

  it("a false statement's translation is another of the learner's words", () => {
    const w = withSentences(10);
    const translations = new Set(w.map((x) => x.translation));
    for (const q of buildTest(w, "s")) if (q.kind === "tf") expect(translations.has(q.shown)).toBe(true);
  });
});

describe("gapSplit", () => {
  it("replaces the phrase with a gap, keeping the sentence as saved", () => {
    expect(gapSplit("We must get rid of it.", "get rid of")).toEqual({ before: "We must ", after: " it." });
  });
  it("matches case and curly apostrophes as _vocab_fold does", () => {
    expect(gapSplit("Don’t Panic now", "don't panic")).toEqual({ before: "", after: " now" });
    expect(gapSplit("I don't know", "DON’T")).toEqual({ before: "I ", after: " know" });
  });
  it("has no gap for a word with no sentence", () => {
    expect(gapSplit(null, "art")).toBeNull();
  });
  it("has no gap when the phrase is inside another word", () => {
    expect(gapSplit("The start of it", "art")).toBeNull();
    expect(gapSplit("Heart", "heart ")).not.toBeNull();
    expect(gapSplit("Hearts", "heart")).toBeNull();
    expect(gapSplit("It's art2", "art")).toBeNull();
  });
  it("has no gap when an apostrophe touches the phrase", () => {
    expect(gapSplit("the dog's bone", "dog")).toBeNull();
    expect(gapSplit("'tis fine", "tis")).toBeNull();
  });
  it("has no gap for an inflected phrase", () => {
    expect(gapSplit("We got rid of it yesterday", "get rid of")).toBeNull();
  });
  it("has no gap when the phrase appears twice", () => {
    expect(gapSplit("Go on and on", "on")).toBeNull();
    expect(gapSplit("art is not start", "art")).toBeNull();
  });
  it("accepts punctuation and the sentence ends as boundaries", () => {
    expect(gapSplit("Well, art.", "art")).toEqual({ before: "Well, ", after: "." });
    expect(gapSplit("art", "art")).toEqual({ before: "", after: "" });
  });
  it("has no gap for an empty phrase", () => {
    expect(gapSplit("anything", "  ")).toBeNull();
  });
  it("has no gap when folding changes the length", () => {
    expect(gapSplit("İ is a letter", "is")).toBeNull();
  });
});

describe("typing questions", () => {
  it("go to gap-eligible words first", () => {
    // Three of ten words have a sentence; the three typing slots must all be gaps.
    const w = Array.from({ length: 10 }, (_, i) => (i < 3 ? word(i, `I said phrase ${i} to her.`) : word(i)));
    for (const seed of ["a", "b", "c", "d"]) {
      const qs = buildTest(w, seed);
      expect(qs.filter((q) => q.kind === "gap")).toHaveLength(3);
      expect(qs.filter((q) => q.kind === "type")).toHaveLength(0);
    }
  });

  it("fall back to type the English for a word with no sentence, an inflected phrase or a doubled one", () => {
    const w = [
      word(0), // no sentence
      word(1, "We got rid of it", "get rid of"), // inflected
      word(2, "go on and on", "on"), // twice
      word(3, "the start of it", "art"), // inside a word
      word(4), word(5), word(6),
    ];
    const qs = buildTest(w, "s");
    expect(kinds(qs).typing).toBe(2);
    expect(qs.filter((q) => q.kind === "gap")).toHaveLength(0);
    expect(qs.filter((q) => q.kind === "type")).toHaveLength(2);
  });

  it("a gap question carries the translation as the hint and the phrase as the answer", () => {
    const q = buildTest(withSentences(10), "s").find((x) => x.kind === "gap");
    expect(q?.kind === "gap" && q.hint.startsWith("перевод")).toBe(true);
    expect(q?.kind === "gap" && q.answer.startsWith("phrase")).toBe(true);
    expect(q?.kind === "gap" && `${q.before}${q.answer}${q.after}`).toMatch(/^I said phrase \d to her\.$/);
  });

  it("a type question prompts with the Russian and answers with the phrase", () => {
    const q = buildTest(noSentences(10), "s").find((x) => x.kind === "type");
    expect(q?.kind === "type" && q.prompt.startsWith("перевод")).toBe(true);
  });
});

describe("typedIsRight", () => {
  it("uses the slots normalisation: case, spacing, curly apostrophes, trailing punctuation", () => {
    expect(typedIsRight("  Don’t   Panic. ", "don't panic")).toBe(true);
    expect(typedIsRight("dont panic", "don't panic")).toBe(false);
  });
  it("an empty answer is never right", () => {
    expect(typedIsRight("", "")).toBe(false);
    expect(typedIsRight("  ", "x")).toBe(false);
  });
});
