import { describe, expect, it } from "vitest";
import { resolveQuiz } from "./resolve";
import type { GoalKey } from "./routes";

const A2 = 1; // Q2 answer 2
const B1 = 3; // Q2 answer 4

describe("resolveQuiz", () => {
  it("is null until the answers are complete", () => {
    expect(resolveQuiz({})).toBeNull();
    expect(resolveQuiz({ goals: ["talk"] })).toBeNull();
    expect(resolveQuiz({ goals: ["talk"], level: A2 })).toBeNull();
  });

  // All 12 single-goal cells. Q3 answer 2 (index 1) where a Q3 is asked.
  const SINGLE: [GoalKey, number, object][] = [
    ["talk", A2, { level: "A2", routes: [{ package: "p1", goal: "talk", start: "fine-thanks-and-you",
      order: ["fine-thanks-and-you", "no-way", "whats-the-word", "talking-about-nothing"],
      quote: { kind: "answer", goal: "talk", branch: "3A", index: 1 } }], songs: null, nextStep: null, songsNoteCandidate: false }],
    ["talk", B1, { level: "B1", routes: [{ package: "p4", goal: "talk", start: "tricky-pairs",
      order: ["tricky-pairs", "drama-queen", "conspiracy-theory"],
      quote: { kind: "answer", goal: "talk", branch: "3B", index: 1 } }], songs: null, nextStep: null, songsNoteCandidate: false }],
    ["travel", A2, { level: "A2", routes: [{ package: "p3", goal: "travel", start: "one-star",
      order: ["one-star", "your-suitcase-flew-without-you", "the-key-is-under-the-mat", "sauce-on-the-side", "just-smile-and-wave"],
      quote: { kind: "answer", goal: "travel", branch: "3C", index: 1 } }], songs: null, nextStep: null, songsNoteCandidate: false }],
    // travel + B1: p3, no remark.
    ["travel", B1, { level: "B1", routes: [{ package: "p3", goal: "travel", start: "one-star",
      order: ["one-star", "your-suitcase-flew-without-you", "the-key-is-under-the-mat", "sauce-on-the-side", "just-smile-and-wave"],
      quote: { kind: "answer", goal: "travel", branch: "3C", index: 1 } }], songs: null, nextStep: null, songsNoteCandidate: false }],
    // work + A2: p1 as the foundation, next step p6; 3D's A2 column.
    ["work", A2, { level: "A2", routes: [{ package: "p1", goal: "work", start: "no-way",
      order: ["no-way", "fine-thanks-and-you", "whats-the-word", "talking-about-nothing"],
      quote: { kind: "answer", goal: "work", branch: "3D", index: 1 } }], songs: null, nextStep: "p6", songsNoteCandidate: false }],
    ["work", B1, { level: "B1", routes: [{ package: "p6", goal: "work", start: "pineapple-on-pizza",
      order: ["pineapple-on-pizza", "houston-we-have-a-problem", "explain-your-job-to-grandma", "dont-be-like-a-gta-6-npc"],
      quote: { kind: "answer", goal: "work", branch: "3D", index: 1 } }], songs: null, nextStep: null, songsNoteCandidate: false }],
    ["grammar", A2, { level: "A2", routes: [{ package: "p2", goal: "grammar", start: "what-happened-last-night",
      order: ["what-happened-last-night", "groundhog-day", "groundhog-day-2", "where-were-you-at-9-p-m", "new-year-new-me"],
      quote: { kind: "answer", goal: "grammar", branch: "3E", index: 1 } }], songs: null, nextStep: null, songsNoteCandidate: false }],
    ["grammar", B1, { level: "B1", routes: [{ package: "p5", goal: "grammar", start: "how-long-have-you-been-seventeen",
      order: ["how-long-have-you-been-seventeen", "never-have-i-ever", "zombie-apocalypse-plan", "how-to-gossip-in-english"],
      quote: { kind: "answer", goal: "grammar", branch: "3F", index: 1 } }], songs: null, nextStep: null, songsNoteCandidate: false }],
    ["natural", A2, { level: "A2", routes: [{ package: "p1", goal: "natural", start: "no-way",
      order: ["no-way", "fine-thanks-and-you", "whats-the-word", "talking-about-nothing"],
      quote: { kind: "goal", goal: "natural" } }], songs: null, nextStep: null, songsNoteCandidate: false }],
    ["natural", B1, { level: "B1", routes: [{ package: "p4", goal: "natural", start: "tricky-pairs",
      order: ["tricky-pairs", "drama-queen", "conspiracy-theory"],
      quote: { kind: "answer", goal: "natural", branch: "3B", index: 1 } }], songs: null, nextStep: null, songsNoteCandidate: false }],
    // fun + A2: p1 from No way!, plus the songs note candidate.
    ["fun", A2, { level: "A2", routes: [{ package: "p1", goal: "fun", start: "no-way",
      order: ["no-way", "fine-thanks-and-you", "whats-the-word", "talking-about-nothing"],
      quote: { kind: "goal", goal: "fun" } }], songs: null, nextStep: null, songsNoteCandidate: true }],
    // fun + B1: the songs showcase with p4's also-fits line.
    ["fun", B1, { level: "B1", routes: [], songs: { goal: "fun", alsoFits: "p4" }, nextStep: null, songsNoteCandidate: false }],
  ];

  it.each(SINGLE)("%s at level answer %i", (goal, level, expected) => {
    expect(resolveQuiz({ goals: [goal], level, branch: { [goal]: 1 } })).toEqual(expected);
  });

  it("two goals, one package: talk + natural at B1 is one route, quoting talk's answer", () => {
    const r = resolveQuiz({ goals: ["natural", "talk"], level: B1, branch: { talk: 2 } })!;
    expect(r.routes).toHaveLength(1);
    expect(r.routes[0]).toMatchObject({ package: "p4", goal: "talk", start: "conspiracy-theory",
      quote: { kind: "answer", goal: "talk", branch: "3B", index: 2 } });
  });

  it("two goals, one package: talk + work at A2 is one route from talk, and the next step still shows", () => {
    const r = resolveQuiz({ goals: ["work", "talk"], level: A2, branch: { talk: 3 } })!;
    expect(r.routes.map((x) => [x.package, x.goal, x.start])).toEqual([["p1", "talk", "talking-about-nothing"]]);
    expect(r.nextStep).toBe("p6");
  });

  it("natural + work at A2: work comes first in the list and asks 3D; next step p6", () => {
    expect(resolveQuiz({ goals: ["natural", "work"], level: A2 })).toBeNull();
    const r = resolveQuiz({ goals: ["natural", "work"], level: A2, branch: { work: 0 } })!;
    expect(r.routes.map((x) => [x.package, x.goal, x.start])).toEqual([["p1", "work", "whats-the-word"]]);
    expect(r.nextStep).toBe("p6");
  });

  it("fun + talk at A2: the songs note candidate holds though talk brought p1", () => {
    const r = resolveQuiz({ goals: ["fun", "talk"], level: A2, branch: { talk: 0 } })!;
    expect(r.routes.map((x) => x.goal)).toEqual(["talk"]);
    expect(r.songsNoteCandidate).toBe(true);
  });

  it("fun + B1 drops the also-fits line when p4 is already a route", () => {
    const r = resolveQuiz({ goals: ["fun", "talk"], level: B1, branch: { talk: 0 } })!;
    expect(r.routes.map((x) => x.package)).toEqual(["p4"]);
    expect(r.songs).toEqual({ goal: "fun", alsoFits: null });
  });

  it("fun + B1 keeps the also-fits line beside another package", () => {
    const r = resolveQuiz({ goals: ["fun", "grammar"], level: B1, branch: { grammar: 0 } })!;
    expect(r.routes.map((x) => [x.package, x.start])).toEqual([["p5", "never-have-i-ever"]]);
    expect(r.songs).toEqual({ goal: "fun", alsoFits: "p4" });
  });

  it("two packages come out in list order", () => {
    const r = resolveQuiz({ goals: ["grammar", "travel"], level: A2, branch: { travel: 3, grammar: 0 } })!;
    expect(r.routes.map((x) => [x.package, x.goal, x.start])).toEqual([
      ["p3", "travel", "just-smile-and-wave"],
      ["p2", "grammar", "groundhog-day"],
    ]);
  });
});
