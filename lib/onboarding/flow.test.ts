import { describe, expect, it } from "vitest";
import { nextStep } from "./flow";

const A2 = 0; // Q2 answer 1
const B1 = 2; // Q2 answer 3

describe("nextStep", () => {
  it("asks Q1, then Q2, counting 3 until the level is known", () => {
    expect(nextStep({})).toEqual({ step: { kind: "goals" }, number: 1, total: 3 });
    expect(nextStep({ goals: [] })).toEqual({ step: { kind: "goals" }, number: 1, total: 3 });
    expect(nextStep({ goals: ["talk"] })).toEqual({ step: { kind: "level" }, number: 2, total: 3 });
    expect(nextStep({ goals: ["talk", "grammar"] })).toEqual({ step: { kind: "level" }, number: 2, total: 3 });
  });

  it("one goal with a Q3: three questions", () => {
    const a = { goals: ["talk"], level: A2 } as const;
    expect(nextStep(a)).toEqual({ step: { kind: "branch", goal: "talk", branch: "3A" }, number: 3, total: 3 });
    expect(nextStep({ ...a, branch: { talk: 1 } })).toEqual({ step: { kind: "done" }, number: 3, total: 3 });
  });

  it("one goal without a Q3: two questions", () => {
    expect(nextStep({ goals: ["natural"], level: A2 })).toEqual({ step: { kind: "done" }, number: 2, total: 2 });
    expect(nextStep({ goals: ["fun"], level: B1 })).toEqual({ step: { kind: "done" }, number: 2, total: 2 });
  });

  it("two goals with two Q3s: four questions, in list order whatever the tap order", () => {
    const a = { goals: ["grammar", "travel"], level: B1 } as const;
    expect(nextStep(a)).toEqual({ step: { kind: "branch", goal: "travel", branch: "3C" }, number: 3, total: 4 });
    expect(nextStep({ ...a, branch: { travel: 0 } })).toEqual({
      step: { kind: "branch", goal: "grammar", branch: "3F" },
      number: 4,
      total: 4,
    });
    expect(nextStep({ ...a, branch: { travel: 0, grammar: 3 } })).toEqual({ step: { kind: "done" }, number: 4, total: 4 });
  });

  it("talk + natural at B1 shares p4: one Q3, talk's", () => {
    const a = { goals: ["natural", "talk"], level: B1 } as const;
    expect(nextStep(a)).toEqual({ step: { kind: "branch", goal: "talk", branch: "3B" }, number: 3, total: 3 });
    expect(nextStep({ ...a, branch: { talk: 0 } }).step.kind).toBe("done");
  });

  it("talk + work at A2 shares p1: one Q3, talk's 3A", () => {
    const a = { goals: ["work", "talk"], level: A2 } as const;
    expect(nextStep(a)).toEqual({ step: { kind: "branch", goal: "talk", branch: "3A" }, number: 3, total: 3 });
  });

  it("natural + talk at A2 asks 3A (talk comes first in the list)", () => {
    expect(nextStep({ goals: ["natural", "talk"], level: A2 })).toEqual({
      step: { kind: "branch", goal: "talk", branch: "3A" },
      number: 3,
      total: 3,
    });
  });

  it("fun at B1 with another goal asks only the other goal's Q3", () => {
    expect(nextStep({ goals: ["fun", "grammar"], level: B1 })).toEqual({
      step: { kind: "branch", goal: "grammar", branch: "3F" },
      number: 3,
      total: 3,
    });
    expect(nextStep({ goals: ["fun", "natural"], level: B1 })).toEqual({
      step: { kind: "branch", goal: "natural", branch: "3B" },
      number: 3,
      total: 3,
    });
  });
});
