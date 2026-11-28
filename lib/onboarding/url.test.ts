import { describe, expect, it } from "vitest";
import { branchesAsked, levelOf, type Answers } from "./flow";
import { resolveQuiz } from "./resolve";
import { GOALS, LEVEL_BY_ANSWER, branchAnswerCount, type GoalKey } from "./routes";
import { encodeAnswers, parseAnswers, withGoals, withLevel } from "./url";

const p = (q: string) => parseAnswers(new URLSearchParams(q));
const stepOf = (q: string) => p(q).position.step;

function allCompletePaths(): Answers[] {
  const goalSets: GoalKey[][] = [];
  GOALS.forEach((a, i) => {
    goalSets.push([a]);
    GOALS.slice(i + 1).forEach((b) => goalSets.push([a, b]));
  });
  const out: Answers[] = [];
  for (const goals of goalSets) {
    for (let level = 0; level < LEVEL_BY_ANSWER.length; level++) {
      const asked = branchesAsked(goals, levelOf(level)!);
      let combos: Partial<Record<GoalKey, number>>[] = [{}];
      for (const { goal, branch } of asked) {
        combos = combos.flatMap((c) =>
          Array.from({ length: branchAnswerCount(branch) }, (_, i) => ({ ...c, [goal]: i })),
        );
      }
      for (const branch of combos) out.push({ goals, level, branch });
    }
  }
  return out;
}

describe("URL codec", () => {
  it("round-trips every complete path", () => {
    const paths = allCompletePaths();
    console.log(`Complete answer paths: ${paths.length}`);
    expect(paths.length).toBeGreaterThan(0);
    for (const a of paths) {
      const q = encodeAnswers(a).toString();
      const back = p(q);
      expect(back.position.step.kind, q).toBe("done");
      expect(back.answers, q).toEqual(a);
      expect(resolveQuiz(back.answers), q).toEqual(resolveQuiz(a));
      // Tap order does not matter: reversed goals parse to the same answers.
      const reversed = new URLSearchParams(q);
      const goals = reversed.getAll("g").reverse();
      reversed.delete("g");
      for (const g of goals) reversed.append("g", g);
      expect(parseAnswers(reversed).answers).toEqual(a);
    }
  });

  it("uses the spec's 1-based numbers", () => {
    expect(encodeAnswers({ goals: ["work", "talk"], level: 0, branch: { talk: 3 } }).toString()).toBe(
      "g=talk&g=work&l=1&talk=4",
    );
  });

  it("resumes at Q1 for any bad goal set", () => {
    for (const q of ["", "g=", "g=dance", "g=talk&g=talk", "g=talk&g=work&g=fun", "g=Talk", "g=talk,work", "l=1&talk=1"]) {
      expect(p(q).answers, q).toEqual({});
      expect(stepOf(q), q).toEqual({ kind: "goals" });
    }
  });

  it("resumes at Q2 for a bad level, keeping the goals", () => {
    for (const q of ["g=talk", "g=talk&l=", "g=talk&l=0", "g=talk&l=5", "g=talk&l=01", "g=talk&l=1.0", "g=talk&l=%201", "g=talk&l=1&l=1", "g=talk&l=-1", "g=talk&l=x&talk=1"]) {
      expect(p(q).answers, q).toEqual({ goals: ["talk"] });
      expect(stepOf(q), q).toEqual({ kind: "level" });
    }
  });

  it("resumes at the Q3 whose answer is missing, out of range or repeated", () => {
    expect(stepOf("g=talk&l=1")).toEqual({ kind: "branch", goal: "talk", branch: "3A" });
    expect(stepOf("g=talk&l=1&talk=5")).toEqual({ kind: "branch", goal: "talk", branch: "3A" });
    expect(stepOf("g=talk&l=3&talk=4")).toEqual({ kind: "branch", goal: "talk", branch: "3B" }); // 3B has 3
    expect(stepOf("g=talk&l=1&talk=1&talk=2")).toEqual({ kind: "branch", goal: "talk", branch: "3A" });
    // The first Q3 is kept; the second is asked again.
    const two = p("g=travel&g=grammar&l=1&travel=2&grammar=9");
    expect(two.answers).toEqual({ goals: ["travel", "grammar"], level: 0, branch: { travel: 1 } });
    expect(two.position).toEqual({ step: { kind: "branch", goal: "grammar", branch: "3E" }, number: 4, total: 4 });
  });

  it("never completes with an answer the flow does not ask", () => {
    // A goal not chosen.
    expect(p("g=talk&l=1&talk=1&grammar=1").answers).toEqual({ goals: ["talk"], level: 0 });
    expect(stepOf("g=talk&l=1&talk=1&grammar=1")).toEqual({ kind: "branch", goal: "talk", branch: "3A" });
    // A branch the level does not ask (natural + A2 has no Q3): back to Q2.
    expect(p("g=natural&l=1&natural=1").answers).toEqual({ goals: ["natural"] });
    // A goal whose package is already in the result asks nothing.
    expect(stepOf("g=talk&g=natural&l=3&talk=1&natural=1")).toEqual({ kind: "branch", goal: "talk", branch: "3B" });
  });

  it("ignores keys that are not the quiz's", () => {
    expect(p("g=natural&l=2&fbclid=abc&utm_source=ig").position.step).toEqual({ kind: "done" });
  });

  it("decodes percent-encoding as any URL does, and survives very long input", () => {
    expect(p("g=t%61lk&l=%31&talk=2").answers).toEqual({ goals: ["talk"], level: 0, branch: { talk: 1 } });
    expect(p("g=%E2%80%AEtalk").answers).toEqual({});
    const long = "x".repeat(100_000);
    expect(p(`g=${long}`).answers).toEqual({});
    expect(p(`g=talk&l=${long}`).answers).toEqual({ goals: ["talk"] });
    expect(p(`g=talk&l=1&talk=${long}`).answers).toEqual({ goals: ["talk"], level: 0, branch: {} });
    expect(p(`g=talk&l=1&talk=1&${"g=talk&".repeat(5000)}`).answers).toEqual({});
  });
});

describe("withLevel / withGoals", () => {
  it("drop Q3 answers that no longer apply when the level changes", () => {
    // talk asks 3A at A2 and 3B at B1: dropped.
    expect(withLevel({ goals: ["talk"], level: 0, branch: { talk: 2 } }, 2)).toEqual({ goals: ["talk"], level: 2, branch: {} });
    // travel asks 3C, work 3D, at both levels: kept.
    expect(withLevel({ goals: ["travel", "work"], level: 0, branch: { travel: 1, work: 3 } }, 3)).toEqual({
      goals: ["travel", "work"],
      level: 3,
      branch: { travel: 1, work: 3 },
    });
    // Within one level band nothing changes.
    expect(withLevel({ goals: ["talk"], level: 0, branch: { talk: 2 } }, 1)).toEqual({ goals: ["talk"], level: 1, branch: { talk: 2 } });
  });

  it("drop Q3 answers that no longer apply when the goals change", () => {
    // talk + work at A2: talk asks 3A. Dropping talk makes work ask 3D: nothing carries.
    expect(withGoals({ goals: ["talk", "work"], level: 0, branch: { talk: 0 } }, ["work"])).toEqual({
      goals: ["work"],
      level: 0,
      branch: {},
    });
    expect(withGoals({ goals: ["talk", "travel"], level: 0, branch: { talk: 0, travel: 2 } }, ["travel", "fun"])).toEqual({
      goals: ["travel", "fun"],
      level: 0,
      branch: { travel: 2 },
    });
  });
});
