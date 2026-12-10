import { describe, expect, it } from "vitest";
import { LiteralMarkerError, convertLiteralMarkers, findLiteralMarkers, markersToRuns, stripMarkers } from "./literalMarkers";

// docs/decisions/0306.

describe("markersToRuns", () => {
  it("turns each tag into the mark its Studio button applies; B is Highlight B, not bold", () => {
    expect(markersToRuns([{ text: "use {A}fault{/A}: {B}It's my fault{/B}, {Em}«вина»{/Em}, {EN}guilt{/EN}." }])).toEqual([
      { text: "use " },
      { text: "fault", marks: ["mark_a"] },
      { text: ": " },
      { text: "It's my fault", marks: ["mark_b"] },
      { text: ", " },
      { text: "«вина»", marks: ["emphasis"] },
      { text: ", " },
      { text: "guilt", marks: ["english"] },
      { text: "." },
    ]);
  });

  it("keeps marks already there, line breaks, and a tag that spans two runs", () => {
    expect(markersToRuns([{ text: "{A}one\n" }, { text: "two{/A} three", marks: ["emphasis"] }])).toEqual([
      { text: "one\n", marks: ["mark_a"] },
      { text: "two", marks: ["emphasis", "mark_a"] },
      { text: " three", marks: ["emphasis"] },
    ]);
  });

  it("nested tags combine", () => {
    expect(markersToRuns([{ text: "{A}a {Em}b{/Em}{/A}" }])).toEqual([
      { text: "a ", marks: ["mark_a"] },
      { text: "b", marks: ["emphasis", "mark_a"] },
    ]);
  });

  it.each([
    ["unclosed", "{A}one"],
    ["closed before it opens", "one{/A}"],
    ["crossed", "{A}one{Em}two{/A}three{/Em}"],
    ["unknown", "{Bold}one{/Bold}"],
    ["A over B", "{A}one {B}two{/B}{/A}"],
  ])("refuses a tag it would have to guess about: %s", (_name, text) => {
    expect(() => markersToRuns([{ text }])).toThrow(LiteralMarkerError);
  });
});

describe("stripMarkers", () => {
  it("removes the tags and nothing else", () => {
    expect(stripMarkers('{A}Say "no".{/A} Write it.\nI ___ {not a tag}. {}')).toBe('Say "no". Write it.\nI ___ {not a tag}. {}');
  });
});

describe("a lesson document", () => {
  const doc = [
    { id: "tip-1", kind: "theory", type: "callout", variant: "tip", text: [{ text: "Say {B}hi{/B}." }] },
    { id: "t-1", kind: "theory", type: "table", header: [[{ text: "{A}Who{/A}" }]], rows: [[[{ text: "Amy" }]]] },
    {
      id: "gaps-1",
      kind: "practice",
      type: "slots",
      payload: { prompt: "{A}Write.{/A}\nI ___.", gaps: [{ id: "g1", acceptedAnswers: ["go"], explanationRef: "why" }], explanations: { why: "Why." } },
    },
    { id: "order-1", kind: "practice", type: "ordering", payload: { prompt: "Order.", elements: [{ id: "e1", text: "{EN}What{/EN}" }] } },
  ];

  it("finds every tagged string with its path", () => {
    expect(findLiteralMarkers(doc).map((m) => m.path)).toEqual([
      "0.text.0.text",
      "1.header.0.0.text",
      "2.payload.prompt",
      "3.payload.elements.0.text",
    ]);
  });

  it("converts inline fields to marks, plain fields to text, and touches nothing else", () => {
    const fixed = convertLiteralMarkers(doc);
    expect(findLiteralMarkers(fixed)).toEqual([]);
    expect(fixed[0]).toEqual({ ...doc[0], text: [{ text: "Say " }, { text: "hi", marks: ["mark_b"] }, { text: "." }] });
    expect(fixed[1]).toEqual({ ...doc[1], header: [[{ text: "Who", marks: ["mark_a"] }]] });
    expect(fixed[2]).toEqual({ ...doc[2], payload: { ...doc[2].payload, prompt: "Write.\nI ___." } });
    expect(fixed[3]).toEqual({ ...doc[3], payload: { prompt: "Order.", elements: [{ id: "e1", text: "What" }] } });
  });

  it("returns a document without tags as it is", () => {
    const clean = [{ id: "p", kind: "theory", type: "prose", text: [{ text: "a" }, { text: "b" }] }];
    expect(convertLiteralMarkers(clean)).toBe(clean);
  });
});
