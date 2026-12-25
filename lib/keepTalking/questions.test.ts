import { describe, expect, it } from "vitest";
import { KT_ID_PREFIX, KT_LEVELS, KT_TYPES } from "./levels";
import { KT_QUESTIONS } from "./questions";

describe("KT_QUESTIONS", () => {
  it("has 250 questions, 50 per level, with distinct ids and texts", () => {
    expect(KT_QUESTIONS).toHaveLength(250);
    expect(new Set(KT_QUESTIONS.map((q) => q.id)).size).toBe(250);
    expect(new Set(KT_QUESTIONS.map((q) => q.text)).size).toBe(250);
    for (const level of KT_LEVELS) expect(KT_QUESTIONS.filter((q) => q.level === level)).toHaveLength(50);
  });

  it("numbers each level 01 to 50 in the list's order, with the level's prefix", () => {
    for (const level of KT_LEVELS) {
      const ids = KT_QUESTIONS.filter((q) => q.level === level).map((q) => q.id);
      expect(ids).toEqual(Array.from({ length: 50 }, (_, i) => `${KT_ID_PREFIX[level]}-${String(i + 1).padStart(2, "0")}`));
    }
    expect(KT_QUESTIONS[0].id).toBe("a2-01");
    expect(KT_QUESTIONS[249].id).toBe("c1-50");
  });

  it("has per level 8 life, 8 story, 9 opinion, 8 choose, 9 imagine, 8 explain, in that order", () => {
    const want = { life: 8, story: 8, opinion: 9, choose: 8, imagine: 9, explain: 8 };
    for (const level of KT_LEVELS) {
      const types = KT_QUESTIONS.filter((q) => q.level === level).map((q) => q.type);
      const expected = KT_TYPES.flatMap((t) => Array.from({ length: want[t] }, () => t));
      expect(types).toEqual(expected);
    }
  });

  it("keeps the owner's example question where the owner's document puts it", () => {
    expect(KT_QUESTIONS.find((q) => q.id === "b1-09")).toEqual({ id: "b1-09", level: "B1", type: "story", text: "Tell me about a trip that didn’t go to plan." });
  });
});
