import { describe, expect, it } from "vitest";
import { parseLessonDocument, serializeLessonDocument, type LessonBlock } from "../lessons";
import { LESSON_IMAGE_BUCKET } from "../lessonImages";
import { duplicateBlock, insertAfter, unreferencedPaths } from "./duplicateBlock";

function counter() {
  let n = 0;
  return () => `copy${++n}`;
}

const text = (t: string) => [{ text: t }];

const BASE = `https://x.supabase.co/storage/v1/object/public/${LESSON_IMAGE_BUCKET}`;

// One valid block of every kind the editor can hold.
const blocks: LessonBlock[] = [
  { id: "t-heading", kind: "theory", type: "heading", level: 2, text: text("Sub") },
  { id: "t-prose", kind: "theory", type: "prose", text: text("Hello") },
  { id: "t-image", kind: "theory", type: "image", url: `${BASE}/c1/a.webp` },
  {
    id: "p-sel",
    kind: "practice",
    item: {
      id: "p-sel",
      type: "selection",
      payload: {
        prompt: "Pick",
        multi: false,
        options: [
          { id: "o1", text: "A" },
          { id: "o2", text: "B" },
        ],
        correctOptionIds: ["o1"],
        explanationRef: "p-sel",
        explanations: { "p-sel": "Because A." },
      },
    },
  },
  {
    id: "p-grid",
    kind: "practice",
    item: {
      id: "p-grid",
      type: "selection_grid",
      payload: {
        prompt: "True?",
        rows: [{ id: "r1", statement: "Sky is blue", correct: true, explanationRef: "r1" }],
        explanations: {},
      },
    },
  },
  {
    id: "p-match",
    kind: "practice",
    item: {
      id: "p-match",
      type: "matching",
      payload: {
        prompt: "Match",
        left: [
          { id: "l1", content: { kind: "image", src: `${BASE}/c1/m.webp`, alt: "A picture" } },
          { id: "l2", content: { kind: "text", text: "two" } },
        ],
        right: [
          { id: "r1", content: { kind: "text", text: "one" } },
          { id: "r2", content: { kind: "text", text: "two" } },
        ],
        pairs: [
          { id: "pa", left: "l1", right: "r1", explanationRef: "pa" },
          { id: "pb", left: "l2", right: "r2", explanationRef: "pb" },
        ],
        explanations: {},
        presentation: "pairs",
      },
    },
  },
  { id: "k-voice", kind: "task", type: "voice", prompt: text("Say it"), maxSeconds: 60, compare: "before", listenFor: ["a lot"] },
  { id: "k-exercise", kind: "task", type: "voice", prompt: text("Say it"), maxSeconds: 60, singleCheck: true },
  { id: "k-writing", kind: "task", type: "writing", prompt: text("Write"), sendToTeacher: true },
];

describe("duplicateBlock", () => {
  it("the fixture document itself parses (positive control)", () => {
    const parsed = parseLessonDocument(serializeLessonDocument(blocks));
    expect(parsed.ok, JSON.stringify(parsed)).toBe(true);
  });

  for (const original of blocks) {
    it(`copies ${original.id} with a new id, and original + copy parse together`, () => {
      const { block: copy } = duplicateBlock(original, counter());
      expect(copy.id).toBe("copy1");
      if (copy.kind === "practice") expect(copy.item.id).toBe("copy1");

      const doc = insertAfter(blocks, blocks.indexOf(original), copy);
      expect(doc).toHaveLength(blocks.length + 1);
      expect(doc[blocks.indexOf(original) + 1]).toBe(copy);
      const parsed = parseLessonDocument(serializeLessonDocument(doc));
      expect(parsed.ok, JSON.stringify(parsed)).toBe(true);
    });
  }

  it("a copy that keeps the old id is rejected (negative control)", () => {
    const doc = insertAfter(blocks, 1, { ...blocks[1] });
    expect(parseLessonDocument(serializeLessonDocument(doc)).ok).toBe(false);
  });

  it("does not mutate the original", () => {
    const before = JSON.stringify(blocks);
    for (const b of blocks) duplicateBlock(b, counter());
    expect(JSON.stringify(blocks)).toBe(before);
  });

  it("re-keys a selection's explanation that points at the item's own id", () => {
    const { block } = duplicateBlock(blocks[3], counter());
    if (block.kind !== "practice" || block.item.type !== "selection") throw new Error("expected selection");
    expect(block.item.payload.explanationRef).toBe("copy1");
    expect(block.item.payload.explanations).toEqual({ copy1: "Because A." });
  });

  it("leaves an explanation ref that is not the item id alone", () => {
    const src: LessonBlock = {
      id: "s2",
      kind: "practice",
      item: {
        id: "s2",
        type: "selection",
        payload: {
          prompt: "Pick",
          multi: false,
          options: [
            { id: "o1", text: "A" },
            { id: "o2", text: "B" },
          ],
          correctOptionIds: ["o1"],
          explanationRef: "why",
          explanations: { why: "Because." },
        },
      },
    };
    const { block } = duplicateBlock(src, counter());
    if (block.kind !== "practice" || block.item.type !== "selection") throw new Error("expected selection");
    expect(block.item.payload.explanationRef).toBe("why");
    expect(block.item.payload.explanations).toEqual({ why: "Because." });
  });

  it("drops compare from a voice task, keeps listenFor, and reports it", () => {
    const result = duplicateBlock(blocks[6], counter());
    expect(result.droppedCompare).toBe(true);
    expect(result.block).not.toHaveProperty("compare");
    expect(result.block).toMatchObject({ type: "voice", listenFor: ["a lot"], maxSeconds: 60 });
  });

  it("keeps singleCheck, and reports no dropped compare", () => {
    const result = duplicateBlock(blocks[7], counter());
    expect(result.droppedCompare).toBe(false);
    expect(result.block).toMatchObject({ singleCheck: true });
  });

  it("two copies of the same before task leave one before slot", () => {
    const first = duplicateBlock(blocks[6], counter()).block;
    expect((first as { compare?: string }).compare).toBeUndefined();
  });
});

describe("insertAfter", () => {
  it("appends on an out-of-range index", () => {
    const extra = { ...blocks[1], id: "x" } as LessonBlock;
    expect(insertAfter(blocks, 99, extra).at(-1)).toBe(extra);
    expect(insertAfter(blocks, -1, extra).at(-1)).toBe(extra);
  });
});

describe("unreferencedPaths", () => {
  it("keeps a queued path another block still uses", () => {
    expect(unreferencedPaths(["c1/a.webp"], blocks)).toEqual([]);
  });

  it("keeps a path used by a matching item's image", () => {
    expect(unreferencedPaths(["c1/m.webp"], blocks)).toEqual([]);
  });

  it("returns a path nothing uses (and de-duplicates)", () => {
    expect(unreferencedPaths(["c1/gone.webp", "c1/gone.webp", "c1/a.webp"], blocks)).toEqual(["c1/gone.webp"]);
  });

  it("returns everything for a document with no images", () => {
    expect(unreferencedPaths(["c1/a.webp"], [blocks[1]])).toEqual(["c1/a.webp"]);
  });
});
