import { describe, expect, it } from "vitest";
import { inlinePlainText, voiceTaskPlainText, writingTaskPlainText } from "./plainText";

describe("voiceTaskPlainText", () => {
  it("renders a before task with its limit and its prompt, marks dropped", () => {
    expect(
      voiceTaskPlainText({
        id: "v1",
        kind: "task",
        type: "voice",
        prompt: [{ text: "Tell us about " }, { text: "your week", marks: ["emphasis", "english"] }, { text: "." }],
        maxSeconds: 180,
        compare: "before",
      }),
    ).toBe("Voice task (before) — up to 3 min\nTell us about your week.");
  });

  it("renders a weekly task with no compare slot", () => {
    expect(
      voiceTaskPlainText({ id: "v2", kind: "task", type: "voice", prompt: [{ text: "Say hello." }], maxSeconds: 90 }),
    ).toBe("Voice task — up to 1 min 30 s\nSay hello.");
  });

  it("names a voice exercise with one check (0261)", () => {
    expect(
      voiceTaskPlainText({
        id: "v3",
        kind: "task",
        type: "voice",
        prompt: [{ text: "Say hello." }],
        maxSeconds: 90,
        singleCheck: true,
      }),
    ).toBe("Voice task (exercise, one check) — up to 1 min 30 s\nSay hello.");
  });

  it("lists the expressions to listen for on their own line (AUTH-020)", () => {
    expect(
      voiceTaskPlainText({
        id: "v3",
        kind: "task",
        type: "voice",
        prompt: [{ text: "Say hello." }],
        maxSeconds: 90,
        listenFor: ["I used to", "by the time"],
      }),
    ).toBe("Voice task — up to 1 min 30 s\nSay hello.\nListen for: I used to; by the time");
  });

  it("adds no line for an empty list", () => {
    expect(
      voiceTaskPlainText({
        id: "v4",
        kind: "task",
        type: "voice",
        prompt: [{ text: "Say hello." }],
        maxSeconds: 90,
        listenFor: [],
      }),
    ).toBe("Voice task — up to 1 min 30 s\nSay hello.");
  });
});

describe("inlinePlainText", () => {
  it("joins runs without separators", () => {
    expect(inlinePlainText([{ text: "a" }, { text: "b", marks: ["mark_a"] }])).toBe("ab");
  });
});

describe("writingTaskPlainText", () => {
  it("renders a sent task and a practice task, line breaks kept", () => {
    const prompt = [{ text: "Situation 1.\nSituation 2.", marks: ["emphasis" as const] }];
    expect(writingTaskPlainText({ id: "w1", kind: "task", type: "writing", prompt, sendToTeacher: true })).toBe(
      "Writing task (answers go to the teacher)\nSituation 1.\nSituation 2.",
    );
    expect(writingTaskPlainText({ id: "w2", kind: "task", type: "writing", prompt, sendToTeacher: false })).toBe(
      "Writing task (practice)\nSituation 1.\nSituation 2.",
    );
  });
});
