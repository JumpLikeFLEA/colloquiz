import { describe, expect, it } from "vitest";
import { groupChapters } from "../lessons/chapterGroups";
import type { LessonBlock } from "../lessons";
import { chapterOutline, currentChapterId } from "./contents";

const heading = (id: string, level: 1 | 2, text: string): LessonBlock => ({
  id,
  kind: "theory",
  type: "heading",
  level,
  text: [{ text }],
});
const prose = (id: string): LessonBlock => ({ id, kind: "theory", type: "prose", text: [{ text: id }] });
const exercise = (id: string): LessonBlock => ({
  id,
  kind: "practice",
  item: {
    id,
    type: "selection",
    payload: {
      prompt: "q",
      multi: false,
      options: [
        { id: "a", text: "A" },
        { id: "b", text: "B" },
      ],
      correctOptionIds: ["a"],
      explanationRef: id,
      explanations: {},
    },
  },
});

const doc = [
  prose("intro"),
  exercise("x0"),
  heading("c1", 1, "Chapter  one"),
  exercise("x1"),
  exercise("x2"),
  heading("sub", 2, "Sub"),
  heading("c2", 1, "Theory only"),
  prose("p"),
];

describe("chapterOutline", () => {
  it("one row per level-1 heading; the intro and level-2 headings get none", () => {
    const rows = chapterOutline(groupChapters(doc), () => false);
    expect(rows.map((r) => r.id)).toEqual(["c1", "c2"]);
  });

  it("counts each chapter's exercises and the answered ones, not the intro's", () => {
    const rows = chapterOutline(groupChapters(doc), (id) => id === "x1" || id === "x0");
    expect(rows).toEqual([
      { id: "c1", title: "Chapter one", answered: 1, total: 2 },
      { id: "c2", title: "Theory only", answered: 0, total: 0 },
    ]);
  });

  it("is empty for a lesson without chapters (positive control: the same groups with one do not)", () => {
    expect(chapterOutline(groupChapters([prose("a"), exercise("b")]), () => true)).toEqual([]);
    expect(chapterOutline(groupChapters(doc), () => true)).toHaveLength(2);
  });
});

describe("currentChapterId", () => {
  const tops = [
    { id: "a", top: -400 },
    { id: "b", top: 120 },
    { id: "c", top: 900 },
  ];
  it("is the last chapter whose top has passed the line", () => {
    expect(currentChapterId(tops, 300)).toBe("b");
    expect(currentChapterId(tops, 1000)).toBe("c");
  });
  it("is the first chapter before any has passed it, and null with none", () => {
    expect(currentChapterId([{ id: "a", top: 500 }], 300)).toBe("a");
    expect(currentChapterId([], 300)).toBeNull();
  });
});
