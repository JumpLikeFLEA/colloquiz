import { describe, expect, it } from "vitest";
import { groupChapters } from "../lessons/chapterGroups";
import type { LessonBlock } from "../lessons";
import { chapterOutline } from "./contents";
import { clipProgress, isAudioBlock, withChapterClips } from "./steps";

const heading = (id: string, text: string): LessonBlock => ({ id, kind: "theory", type: "heading", level: 1, text: [{ text }] });
const prose = (id: string): LessonBlock => ({ id, kind: "theory", type: "prose", text: [{ text: id }] });
const audio = (id: string): LessonBlock => ({ id, kind: "theory", type: "audio", url: `https://example.com/${id}.mp3` });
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

describe("clipProgress (PLAY-027, 0310 Decision 2)", () => {
  const doc = [audio("a1"), prose("p"), audio("a2")];

  it("counts the lesson's clips and the heard ones", () => {
    expect(clipProgress(doc, new Set())).toEqual({ answered: 0, total: 2 });
    expect(clipProgress(doc, new Set(["a2"]))).toEqual({ answered: 1, total: 2 });
  });

  it("ignores a heard id that is not a clip of this document", () => {
    expect(clipProgress(doc, new Set(["p", "elsewhere", "a1"]))).toEqual({ answered: 1, total: 2 });
  });

  it("only audio theory blocks are clips", () => {
    expect(doc.map(isAudioBlock)).toEqual([true, false, true]);
  });
});

describe("withChapterClips (PLAY-027, 0310 Decision 6)", () => {
  const doc = [
    audio("intro-clip"),
    heading("c1", "Listen"),
    audio("a1"),
    audio("a2"),
    heading("c2", "Mixed"),
    exercise("x1"),
    audio("a3"),
    heading("c3", "Theory only"),
    prose("p"),
  ];
  const groups = groupChapters(doc);
  const rows = (answered: string[], heard: string[]) =>
    withChapterClips(chapterOutline(groups, (id) => answered.includes(id)), groups, new Set(heard)).map(({ id, answered: a, total }) => ({
      id,
      answered: a,
      total,
    }));

  it("an audio-only chapter counts its clips; a mixed one both; the intro's clip belongs to no row", () => {
    expect(rows(["x1"], ["a1", "intro-clip"])).toEqual([
      { id: "c1", answered: 1, total: 2 },
      { id: "c2", answered: 1, total: 2 },
      { id: "c3", answered: 0, total: 0 },
    ]);
  });

  it("an exercise answered alone does not finish a chapter with an unheard clip (positive control: with it heard, it does)", () => {
    expect(rows(["x1"], [])[1]).toEqual({ id: "c2", answered: 1, total: 2 });
    expect(rows(["x1"], ["a3"])[1]).toEqual({ id: "c2", answered: 2, total: 2 });
  });
});
