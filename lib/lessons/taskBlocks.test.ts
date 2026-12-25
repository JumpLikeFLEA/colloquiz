import { describe, expect, it } from "vitest";
import type { ItemScoreResult } from "../items";
import { explanationsForSession, scoreSession, sessionProgress } from "../lessonPlayer/session";
import { countPracticeBlocks, parseLessonDocument, serializeLessonDocument } from "./parseLessonDocument";
import { WRITING_ANSWER_MAX_CHARS, formatVoiceDuration } from "./taskBlocks";

function voiceBlock(id: string, extra: Record<string, unknown> = {}) {
  return { id, kind: "task", type: "voice", prompt: [{ text: "Tell us about your week." }], maxSeconds: 180, ...extra };
}

function selectionBlock(id: string) {
  return {
    id,
    kind: "practice",
    type: "selection",
    payload: {
      prompt: "Pick 'cat'",
      multi: false,
      options: [
        { id: "a", text: "Cat" },
        { id: "b", text: "Dog" },
      ],
      correctOptionIds: ["a"],
      explanationRef: "r1",
      explanations: { r1: "\"Cat\" means \"cat\"." },
    },
  };
}

function proseBlock(id: string) {
  return { id, kind: "theory", type: "prose", text: [{ text: "Cats are animals." }] };
}

describe("parseLessonDocument — voice task blocks (VOICE-003)", () => {
  it("parses a voice task among theory and practice blocks", () => {
    const result = parseLessonDocument([proseBlock("p1"), voiceBlock("v1", { compare: "before" }), selectionBlock("q1")]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.document[1]).toEqual({
      id: "v1",
      kind: "task",
      type: "voice",
      prompt: [{ text: "Tell us about your week." }],
      maxSeconds: 180,
      compare: "before",
    });
  });

  it("accepts a voice task with no compare slot", () => {
    const result = parseLessonDocument([voiceBlock("v1")]);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.document[0]).not.toHaveProperty("compare");
  });

  it.each([
    ["no maxSeconds", { maxSeconds: undefined }, "v1: maxSeconds"],
    ["maxSeconds below the floor", { maxSeconds: 14 }, "v1: maxSeconds"],
    ["maxSeconds above the cap", { maxSeconds: 601 }, "v1: maxSeconds"],
    ["fractional maxSeconds", { maxSeconds: 90.5 }, "v1: maxSeconds"],
    ["an unknown compare slot", { compare: "middle" }, "v1: compare"],
    ["an empty prompt", { prompt: [] }, "v1: prompt"],
    ["an unknown task type", { type: "video" }, "v1: type"],
  ])("rejects %s and names the block and field", (_label, extra, field) => {
    const result = parseLessonDocument([voiceBlock("v1", extra)]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.map((e) => e.field)).toContain(field);
  });

  it("accepts a voice exercise with one check (0261)", () => {
    const result = parseLessonDocument([voiceBlock("v1", { singleCheck: true })]);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.document[0]).toMatchObject({ singleCheck: true });
  });

  it.each([
    ["singleCheck false (never stored)", { singleCheck: false }],
    ["singleCheck with a compare slot", { singleCheck: true, compare: "before" }],
  ])("rejects %s", (_label, extra) => {
    const result = parseLessonDocument([voiceBlock("v1", extra)]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.map((e) => e.field)).toContain("v1: singleCheck");
  });

  it("rejects an unrecognized field (strict, like theory blocks)", () => {
    const result = parseLessonDocument([voiceBlock("v1", { scored: true })]);
    expect(result.ok).toBe(false);
  });

  it("enforces unique block ids across task and other blocks", () => {
    const result = parseLessonDocument([proseBlock("x"), voiceBlock("x")]);
    expect(result.ok).toBe(false);
  });

  it("round-trips through serializeLessonDocument unchanged", () => {
    const raw = [proseBlock("p1"), voiceBlock("v1", { compare: "after" }), selectionBlock("q1")];
    const first = parseLessonDocument(raw);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const again = parseLessonDocument(serializeLessonDocument(first.document));
    expect(again).toEqual(first);
  });
});

describe("voice task listenFor (AUTH-020)", () => {
  const parse = (listenFor: unknown) => parseLessonDocument([voiceBlock("v1", { listenFor })]);

  it("accepts a list and trims each expression", () => {
    const result = parse(["  I used to  ", "by the time"]);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.document[0]).toMatchObject({ listenFor: ["I used to", "by the time"] });
  });

  it("accepts 24 items of 60 characters, the limits themselves", () => {
    const items = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0") + "x".repeat(58));
    expect(items[0]).toHaveLength(60);
    expect(parse(items).ok).toBe(true);
  });

  it("keeps a block without the field valid and does not add one", () => {
    const result = parseLessonDocument([voiceBlock("v1")]);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.document[0]).not.toHaveProperty("listenFor");
  });

  it.each([
    ["25 items", Array.from({ length: 25 }, (_, i) => "item " + i), "v1: listenFor"],
    ["a 61-character item", ["x".repeat(61)], "v1: listenFor[0]"],
    ["an empty item", [""], "v1: listenFor[0]"],
    ["a blank item (empty after trimming)", ["   "], "v1: listenFor[0]"],
    ["a duplicate", ["by the time", "by the time"], "v1: listenFor"],
    ["a duplicate that differs only in surrounding spaces", ["by the time", " by the time "], "v1: listenFor"],
    ["a non-array", "by the time", "v1: listenFor"],
    ["a non-string item", [3], "v1: listenFor[0]"],
  ])("rejects %s and names the field", (_label, listenFor, field) => {
    const result = parse(listenFor);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.map((e) => e.field)).toContain(field);
  });

  it("round-trips through serializeLessonDocument unchanged", () => {
    const first = parseLessonDocument([voiceBlock("v1", { compare: "after", listenFor: ["I used to"] })]);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(parseLessonDocument(serializeLessonDocument(first.document))).toEqual(first);
  });
});

describe("voice task prompt line breaks (docs/decisions/0224)", () => {
  const twoSituations = [
    { text: "Situation 1.", marks: ["emphasis"] },
    { text: " You're at work.\n" },
    { text: "Situation 2.", marks: ["emphasis"] },
    { text: " A friend wants your umbrella." },
  ];

  it("accepts a newline inside a run and keeps it", () => {
    const result = parseLessonDocument([voiceBlock("v1", { prompt: twoSituations })]);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.document[0]).toMatchObject({ prompt: twoSituations });
  });

  it("stores CRLF and a lone CR as LF", () => {
    const result = parseLessonDocument([voiceBlock("v1", { prompt: [{ text: "One\r\nTwo\rThree" }] })]);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.document[0]).toMatchObject({ prompt: [{ text: "One\nTwo\nThree" }] });
  });

  it.each([
    ["a tab", "One\tTwo"],
    ["another control character", "One\u0007Two"],
  ])("still rejects %s in the prompt", (_label, text) => {
    const result = parseLessonDocument([voiceBlock("v1", { prompt: [{ text }] })]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.map((e) => e.field).join(" ")).toContain("prompt");
  });

  it("takes line breaks in a theory block's text, not in a heading (docs/decisions/0233)", () => {
    const prose = { id: "p1", kind: "theory", type: "prose", text: [{ text: "One\nTwo" }] };
    expect(parseLessonDocument([prose]).ok).toBe(true);
    const heading = { id: "h1", kind: "theory", type: "heading", level: 1, text: [{ text: "One\nTwo" }] };
    expect(parseLessonDocument([heading]).ok).toBe(false);
  });

  it("round-trips through serializeLessonDocument unchanged", () => {
    const first = parseLessonDocument([voiceBlock("v1", { prompt: twoSituations })]);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(parseLessonDocument(serializeLessonDocument(first.document))).toEqual(first);
  });
});

describe("a voice task leaves count, score and completion alone", () => {
  const withVoice = parseLessonDocument([proseBlock("p1"), voiceBlock("v1"), selectionBlock("q1"), voiceBlock("v2")]);
  const withoutVoice = parseLessonDocument([proseBlock("p1"), selectionBlock("q1")]);
  if (!withVoice.ok || !withoutVoice.ok) throw new Error("fixture must parse");
  const correct: ItemScoreResult = {
    earned: 1,
    possible: 1,
    subResults: [{ id: "q1", correct: true, earned: 1, possible: 1, explanationRef: "r1" }],
  };
  const wrong: ItemScoreResult = {
    earned: 0,
    possible: 1,
    subResults: [{ id: "q1", correct: false, earned: 0, possible: 1, explanationRef: "r1" }],
  };

  it("is not counted as an item (published_item_count)", () => {
    expect(countPracticeBlocks(withVoice.document)).toBe(1);
    expect(countPracticeBlocks(withVoice.document)).toBe(countPracticeBlocks(withoutVoice.document));
  });

  it("does not change the lesson score", () => {
    expect(scoreSession(withVoice.document, { q1: correct })).toEqual(scoreSession(withoutVoice.document, { q1: correct }));
  });

  it("does not hold back completion: every exercise answered without touching the voice task", () => {
    expect(sessionProgress(withVoice.document, { q1: correct })).toEqual({ answered: 1, total: 1 });
  });

  it("ignores a result filed under a voice task's id", () => {
    const results = { v1: wrong };
    expect(sessionProgress(withVoice.document, results)).toEqual({ answered: 0, total: 1 });
    expect(scoreSession(withVoice.document, results)).toEqual(scoreSession(withVoice.document, {}));
    expect(explanationsForSession(withVoice.document, results).size).toBe(0);
  });
});

describe("formatVoiceDuration", () => {
  it.each([
    [45, "45 s"],
    [60, "1 min"],
    [150, "2 min 30 s"],
    [180, "3 min"],
    [600, "10 min"],
  ])("%i s reads as %s", (seconds, expected) => {
    expect(formatVoiceDuration(seconds)).toBe(expected);
    expect(formatVoiceDuration(seconds, "en")).toBe(expected);
  });

  // docs/decisions/0364: a lesson page in Russian.
  it.each([
    [45, "45 с"],
    [60, "1 мин"],
    [150, "2 мин 30 с"],
  ])("%i s reads as %s in Russian", (seconds, expected) => {
    expect(formatVoiceDuration(seconds, "ru")).toBe(expected);
  });
});

function writingBlock(id: string, extra: Record<string, unknown> = {}) {
  return { id, kind: "task", type: "writing", prompt: [{ text: "Describe your last holiday." }], sendToTeacher: true, ...extra };
}

describe("parseLessonDocument — writing task blocks (WRITE-001)", () => {
  it("parses a ticked and an unticked writing task and round-trips them", () => {
    const doc = [proseBlock("p1"), writingBlock("w1"), writingBlock("w2", { sendToTeacher: false })];
    const result = parseLessonDocument(doc);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.document[1]).toEqual(writingBlock("w1"));
    expect(result.document[2]).toMatchObject({ sendToTeacher: false });
    const again = parseLessonDocument(JSON.parse(JSON.stringify(serializeLessonDocument(result.document))));
    expect(again).toEqual(result);
  });

  it("refuses a task with sendToTeacher missing", () => {
    const result = parseLessonDocument([writingBlock("w1", { sendToTeacher: undefined })]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(JSON.stringify(result.errors)).toContain("sendToTeacher");
  });

  it("refuses a non-boolean sendToTeacher and an extra field", () => {
    expect(parseLessonDocument([writingBlock("w1", { sendToTeacher: "yes" })]).ok).toBe(false);
    expect(parseLessonDocument([writingBlock("w1", { maxSeconds: 180 })]).ok).toBe(false);
  });

  it("accepts a prompt with line breaks", () => {
    const result = parseLessonDocument([writingBlock("w1", { prompt: [{ text: "Situation 1.\n\nSituation 2." }] })]);
    expect(result.ok).toBe(true);
  });

  it("does not count a writing task as an exercise", () => {
    const result = parseLessonDocument([writingBlock("w1"), selectionBlock("q1")]);
    expect(result.ok).toBe(true);
    if (result.ok) expect(countPracticeBlocks(result.document)).toBe(1);
  });

  it("exports the answer cap", () => {
    expect(WRITING_ANSWER_MAX_CHARS).toBe(4000);
  });
});
