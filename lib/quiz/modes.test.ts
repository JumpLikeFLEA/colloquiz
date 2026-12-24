import { describe, expect, it } from "vitest";
import { QUIZ_MIN, modeState, usableWordCount, type QuizWord } from "./modes";
import { QUIZ_PATH, doorsHref, quizHref, quizModeHref } from "./href";

const w = (translation: string | null, courseId: string | null = "c1", fitsRule = true): QuizWord => ({ translation, fitsRule, courseId });
const ALL_BUILT = { study: true, test: true, match: true, doors: true };

describe("usableWordCount", () => {
  it("counts distinct translations", () => {
    expect(usableWordCount([w("дом"), w("кот"), w("пёс")], null)).toBe(3);
  });

  it("counts two words with the same translation once, after the slots normalisation", () => {
    expect(usableWordCount([w("Дом."), w("  дом "), w("кот")], null)).toBe(2);
  });

  it("does not count a long own note or a word with no translation", () => {
    const words = [w("дом"), w("кот", "c1", false), w(null), w("   "), w("пёс")];
    expect(usableWordCount(words, null)).toBe(2);
  });

  it("narrows to a course, and a word with no course is under All only", () => {
    const words = [w("дом", "c1"), w("кот", "c2"), w("пёс", null)];
    expect(usableWordCount(words, "c1")).toBe(1);
    expect(usableWordCount(words, "c2")).toBe(1);
    expect(usableWordCount(words, null)).toBe(3);
    expect(usableWordCount(words, "c3")).toBe(0);
  });

  it("counts a translation shared across two courses once under All, once under each", () => {
    const words = [w("дом", "c1"), w("дом", "c2")];
    expect(usableWordCount(words, null)).toBe(1);
    expect(usableWordCount(words, "c1")).toBe(1);
  });
});

describe("modeState", () => {
  it("states the minimums the cards set: Study 1, Test 4, Match 6, Dino Doors 6", () => {
    expect(QUIZ_MIN).toEqual({ study: 1, test: 4, match: 6, doors: 6 });
  });

  it.each([
    ["study", 0, false, 1],
    ["study", 1, true, 0],
    ["test", 3, false, 1],
    ["test", 4, true, 0],
    ["match", 5, false, 1],
    ["match", 6, true, 0],
    ["match", 0, false, 6],
    ["doors", 5, false, 1],
    ["doors", 6, true, 0],
  ] as const)("%s with %i words", (mode, n, enabled, missing) => {
    const s = modeState(mode, n, ALL_BUILT);
    expect(s.enabled).toBe(enabled);
    if (!s.enabled && s.reason === "needs_words") {
      expect(s.missing).toBe(missing);
      expect(s.need).toBe(QUIZ_MIN[mode]);
    }
  });

  it("is off with the reason 'not_built' while its route does not exist, and needs_words wins below the minimum", () => {
    expect(modeState("study", 5, { study: false, test: true, match: true, doors: true })).toEqual({ enabled: false, reason: "not_built" });
    expect(modeState("test", 1, { study: true, test: false, match: true, doors: true })).toMatchObject({ reason: "needs_words", missing: 3 });
  });
});

describe("hrefs", () => {
  it("leaves the default out of the URL and encodes the course", () => {
    expect(quizHref(null)).toBe(QUIZ_PATH);
    expect(quizHref("abc")).toBe("/my/quiz?course=abc");
    expect(quizModeHref("test", null)).toBe("/my/quiz/test");
    expect(quizModeHref("match", "a b")).toBe("/my/quiz/match?course=a+b");
    expect(quizModeHref("doors", null)).toBe("/my/quiz/doors");
  });

  it("gives Dino Doors' attempt as ?t=, the first one bare", () => {
    expect(doorsHref(null)).toBe("/my/quiz/doors");
    expect(doorsHref(null, 1)).toBe("/my/quiz/doors?t=1");
    expect(doorsHref("c 1", 2)).toBe("/my/quiz/doors?course=c+1&t=2");
  });
});
