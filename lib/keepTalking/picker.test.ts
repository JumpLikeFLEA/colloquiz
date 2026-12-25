import { describe, expect, it } from "vitest";
import { KT_LEVELS, type KtQuestion, type KtType } from "./levels";
import { EMPTY_LEVEL_PROGRESS, pickQuestion, type LevelProgress } from "./picker";
import { KT_QUESTIONS } from "./questions";
import { seeded } from "./testRandom";

const pool = (level: string) => KT_QUESTIONS.filter((q) => q.level === level);

function run(qs: readonly KtQuestion[], n: number, random: () => number, start: LevelProgress = EMPTY_LEVEL_PROGRESS) {
  let p = start;
  const picks: KtQuestion[] = [];
  for (let i = 0; i < n; i++) {
    const r = pickQuestion(qs, p, random)!;
    picks.push(r.question);
    p = r.progress;
  }
  return { picks, progress: p };
}

describe("pickQuestion", () => {
  it("gives 50 distinct questions per level before any repeats", () => {
    for (const level of KT_LEVELS) {
      for (const seed of [1, 2, 3, 42, 1234]) {
        const { picks } = run(pool(level), 50, seeded(seed));
        expect(new Set(picks.map((q) => q.id)).size).toBe(50);
        expect(picks.every((q) => q.level === level)).toBe(true);
      }
    }
  });

  it("over 10 cycles never gives the same type twice in a row", () => {
    for (const level of KT_LEVELS) {
      for (const seed of [7, 8, 9, 10, 11, 12, 13, 14]) {
        const { picks } = run(pool(level), 500, seeded(seed));
        for (let i = 1; i < picks.length; i++) {
          expect(picks[i].type, `${level} seed ${seed} pick ${i}`).not.toBe(picks[i - 1].type);
        }
      }
    }
  });

  it("starts a new cycle with a question other than the last of the old one", () => {
    for (const seed of [1, 5, 99, 2024, 31337]) {
      const random = seeded(seed);
      const qs = pool("B2");
      let p = EMPTY_LEVEL_PROGRESS;
      for (let cycle = 0; cycle < 10; cycle++) {
        const { picks, progress } = run(qs, 50, random, p);
        if (cycle > 0) expect(picks[0].id).not.toBe(p.lastId);
        expect(new Set(picks.map((q) => q.id)).size).toBe(50);
        p = progress;
      }
    }
  });

  it("resets the used list when the bag is empty, keeping only the new pick", () => {
    const qs = pool("A2");
    const { progress } = run(qs, 50, seeded(3));
    expect(progress.used).toHaveLength(50);
    const next = pickQuestion(qs, progress, seeded(4))!;
    expect(next.progress.used).toEqual([next.question.id]);
  });

  it("takes a type that makes up more than half of the bag", () => {
    // Bag: 3 opinion, 1 story, 1 life; the last type was story. Opinion is 3 of 5.
    const qs = pool("B1");
    const keep = new Set(["b1-17", "b1-18", "b1-19", "b1-09", "b1-01"]);
    const used = qs.filter((q) => !keep.has(q.id)).map((q) => q.id);
    const start: LevelProgress = { used, lastId: "b1-10", lastType: "story" };
    for (let seed = 0; seed < 50; seed++) {
      const r = pickQuestion(qs, start, seeded(seed))!;
      expect(r.question.type).toBe("opinion");
    }
    // The same bag with no heavy type (2 opinion of 4) may give life too.
    const lighter = { ...start, used: [...used, "b1-19"] };
    const seen = new Set<KtType>();
    for (let seed = 0; seed < 50; seed++) seen.add(pickQuestion(qs, lighter, seeded(seed))!.question.type);
    expect(seen).toEqual(new Set(["opinion", "life"]));
  });

  it("does not take the last type when another is left, even with a heavy last type in the bag", () => {
    const qs = pool("C1");
    const keep = new Set(["c1-17", "c1-18", "c1-19", "c1-01"]);
    const used = qs.filter((q) => !keep.has(q.id)).map((q) => q.id);
    const r = pickQuestion(qs, { used, lastId: "c1-20", lastType: "opinion" }, seeded(1))!;
    expect(r.question.id).toBe("c1-01");
  });

  it("puts the pick on the used list at once, so a skipped question counts as used", () => {
    const qs = pool("A2");
    const a = pickQuestion(qs, EMPTY_LEVEL_PROGRESS, seeded(1))!;
    expect(a.progress).toEqual({ used: [a.question.id], lastId: a.question.id, lastType: a.question.type });
    const b = pickQuestion(qs, a.progress, seeded(2))!;
    expect(b.question.id).not.toBe(a.question.id);
    expect(b.question.type).not.toBe(a.question.type);
    expect(b.progress.used).toEqual([a.question.id, b.question.id]);
  });

  it("handles an empty and a one-question pool", () => {
    expect(pickQuestion([], EMPTY_LEVEL_PROGRESS, seeded(1))).toBeNull();
    const one = [pool("A2")[0]];
    const a = pickQuestion(one, EMPTY_LEVEL_PROGRESS, seeded(1))!;
    expect(pickQuestion(one, a.progress, seeded(1))!.question.id).toBe(one[0].id);
  });
});
