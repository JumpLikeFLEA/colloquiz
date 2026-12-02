import { describe, expect, it } from "vitest";
import { blockText, courseSourceText } from "./sourceText";

const prose = { id: "p-1", kind: "theory", type: "prose", content: [{ text: "Say " }, { text: "No way!", marks: ["english"] }] };
const gaps = {
  id: "q-1",
  kind: "practice",
  type: "slots",
  payload: {
    prompt: "Fill the gap",
    text: [{ text: "I ___ a truck." }],
    gaps: [{ id: "g1", acceptedAnswers: ["bought", "'ve bought"], explanationRef: "r1" }],
  },
  explanations: { r1: { why: "Объяснение по-русски" } },
};
const voice = { id: "v-1", kind: "task", type: "voice", prompt: [{ text: "Tell a friend your news." }], listenFor: ["No way!", "Guess what"] };

describe("blockText", () => {
  it("keeps authored words, joins runs, drops ids and kinds", () => {
    expect(blockText(prose)).toBe("Say No way!");
  });

  it("reads prompts, sentences and accepted answers, and leaves explanations out", () => {
    const line = blockText(gaps);
    expect(line).toBe("Fill the gap I ___ a truck. (bought / 've bought)");
    expect(line).not.toContain("Объяснение");
  });

  it("reads a voice task's expressions", () => {
    expect(blockText(voice)).toBe("Tell a friend your news. (No way! / Guess what)");
  });

  it("is empty for a block with no text", () => {
    expect(blockText({ id: "x", kind: "theory", type: "video", videoId: "abc" })).toBe("");
  });
});

describe("courseSourceText", () => {
  it("orders lessons by ordinal and heads each one", () => {
    const text = courseSourceText("No way", [
      { ordinal: 2, title: "Second", document: [voice] },
      { ordinal: 1, title: "First", document: [prose, { type: "video" }] },
    ]);
    expect(text).toBe("# No way\n\n## 1. First\nSay No way!\n\n## 2. Second\nTell a friend your news. (No way! / Guess what)");
  });

  it("cuts a long course and says so", () => {
    const text = courseSourceText("Long", [{ ordinal: 1, title: "L", document: [prose] }], 10);
    expect(text).toBe("# Long\n\n##\n\n[cut at 10 characters]");
  });

  it("tolerates a document that is not an array", () => {
    expect(courseSourceText("C", [{ ordinal: 1, title: "L", document: null }])).toBe("# C\n\n## 1. L");
  });
});
