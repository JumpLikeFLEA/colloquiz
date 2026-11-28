import { describe, expect, it } from "vitest";
import { branchAnswerHref, levelAnswerHref, startHref, viewedStep } from "./nav";
import { parseAnswers } from "./url";

const parse = (qs: string) => parseAnswers(new URLSearchParams(qs)).answers;

describe("startHref", () => {
  it("is /start with no answers and carries the view", () => {
    expect(startHref({})).toBe("/start");
    expect(startHref(parse("g=talk&l=1&talk=2"), 1)).toBe("/start?g=talk&l=1&talk=2&q=1");
  });
});

describe("viewedStep", () => {
  const full = parse("g=talk&g=work&l=1&talk=1"); // talk+work at A2: p1 twice, one Q3 (talk), work asks nothing

  it("is the resume point with no request or a malformed one", () => {
    for (const q of [null, undefined, "", "0", "10", "x", "2.5", "-1"]) {
      expect(viewedStep(parse("g=talk"), q).step.kind).toBe("level");
    }
  });

  it("shows an earlier step, with the total unchanged", () => {
    expect(viewedStep(full, "1")).toMatchObject({ step: { kind: "goals" }, number: 1, total: 3 });
    expect(viewedStep(full, "2")).toMatchObject({ step: { kind: "level" }, number: 2 });
    expect(viewedStep(full, "3")).toMatchObject({ step: { kind: "branch", goal: "talk", branch: "3A" }, number: 3 });
  });

  it("never reaches ahead of the answers", () => {
    const partial = parse("g=talk");
    expect(viewedStep(partial, "3").step.kind).toBe("level");
    expect(viewedStep(parse(""), "2").step.kind).toBe("goals");
  });

  it("a step past the asked ones falls back to the resume point (no Q4 for talk + work at A2)", () => {
    expect(viewedStep(full, "4").step.kind).toBe("done");
  });
});

describe("answer links", () => {
  it("a Q2 link drops the Q3 answers that no longer apply and keeps the ones that do", () => {
    const answers = parse("g=talk&g=travel&l=1&talk=2&travel=3");
    // A2 -> B1: talk's 3A becomes 3B (dropped); travel's 3C is the same question (kept).
    expect(levelAnswerHref(answers, 2)).toBe("/start?g=talk&g=travel&l=3&travel=3");
  });

  it("a Q3 link adds one answer and leaves the rest", () => {
    expect(branchAnswerHref(parse("g=talk&g=travel&l=1&talk=2"), "travel", 0)).toBe("/start?g=talk&g=travel&l=1&talk=2&travel=1");
  });
});
