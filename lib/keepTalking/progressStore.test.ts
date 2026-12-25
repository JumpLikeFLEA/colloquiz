import { describe, expect, it } from "vitest";
import { KT_QUESTIONS } from "./questions";
import { EMPTY_LEVEL_PROGRESS, pickQuestion } from "./picker";
import { EMPTY_PROGRESS, knownQuestions, loadProgress, parseProgress, progressKey, saveProgress, serializeProgress, type KtProgress } from "./progressStore";
import { seeded } from "./testRandom";

const known = knownQuestions(KT_QUESTIONS);

function memoryStore() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

describe("progressStore", () => {
  it("round-trips the level and every level's used list", () => {
    let b1 = EMPTY_LEVEL_PROGRESS;
    const random = seeded(5);
    for (let i = 0; i < 7; i++) b1 = pickQuestion(KT_QUESTIONS.filter((q) => q.level === "B1"), b1, random)!.progress;
    const c1 = pickQuestion(KT_QUESTIONS.filter((q) => q.level === "C1"), EMPTY_LEVEL_PROGRESS, random)!.progress;
    const p: KtProgress = { level: "C1", perLevel: { B1: b1, C1: c1 } };
    expect(parseProgress(serializeProgress(p), known)).toEqual(p);

    const store = memoryStore();
    expect(saveProgress(store, "user-1", p)).toBe(true);
    expect(store.m.has(progressKey("user-1"))).toBe(true);
    expect(loadProgress(store, "user-1", known)).toEqual(p);
    expect(loadProgress(store, "user-2", known)).toEqual(EMPTY_PROGRESS);
  });

  it("starts fresh from a corrupt or foreign value", () => {
    for (const raw of ["{not json", "null", "[]", "42", '"B1"', "", null]) {
      expect(parseProgress(raw, known)).toEqual(EMPTY_PROGRESS);
    }
    expect(parseProgress(JSON.stringify({ level: "Z9", perLevel: "x" }), known)).toEqual(EMPTY_PROGRESS);
  });

  it("drops unknown ids, ids of another level, and a last type whose id is gone", () => {
    const raw = JSON.stringify({
      level: "B2",
      perLevel: { B2: { used: ["b2-01", "gone-99", "a2-01", "b2-01", 7], lastId: "gone-99", lastType: "life" }, A2: { used: "nope" } },
    });
    expect(parseProgress(raw, known)).toEqual({
      level: "B2",
      perLevel: { B2: { used: ["b2-01"], lastId: null, lastType: null }, A2: { used: [], lastId: null, lastType: null } },
    });
  });

  it("reads the last type from the question list, not from what was stored", () => {
    const raw = JSON.stringify({ level: null, perLevel: { A2: { used: ["a2-09"], lastId: "a2-09", lastType: "life" } } });
    expect(parseProgress(raw, known).perLevel.A2).toEqual({ used: ["a2-09"], lastId: "a2-09", lastType: "story" });
  });

  it("goes on in memory when the store throws or is missing", () => {
    const broken = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(loadProgress(broken, "u", known)).toEqual(EMPTY_PROGRESS);
    expect(saveProgress(broken, "u", { level: "A2", perLevel: {} })).toBe(false);
    expect(loadProgress(null, "u", known)).toEqual(EMPTY_PROGRESS);
    expect(saveProgress(null, "u", EMPTY_PROGRESS)).toBe(false);
  });
});
