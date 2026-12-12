import { describe, expect, it } from "vitest";
import type { RawWritingCheck } from "./schema";
import { IMPROVED_MAX_LENGTH, MAX_ERRORS, MAX_STRENGTHS, MAX_UPGRADES, sentenceAround, validateWritingCheck } from "./validate";

const answer = "I work as a engineer. I am responsible for testing. I work as a engineer in Belgrade.";
const ctx = { answer, expressionsListed: ["I'm responsible for", "I work as"], level: "B1" as const };

function raw(over: Partial<RawWritingCheck> = {}): RawWritingCheck {
  return {
    task_fit: "on_task",
    summary: "Clear and short.",
    strengths: [{ quote: "responsible for testing", note: "Good phrase." }],
    errors: [{ quote: "as a engineer", correction: "as an engineer", category: "grammar", explanation: "An before a vowel sound." }],
    main_error: 0,
    upgrades: [],
    expressions_used: [{ expression: "I work as", quote: "I work as" }],
    improved: "I work as an engineer. I am responsible for testing.",
    goal: "Use an before a vowel sound.",
    ...over,
  };
}

describe("validateWritingCheck (WRITE-008)", () => {
  it("keeps exact quotes with their offsets, and the model's other fields", () => {
    const out = validateWritingCheck(raw(), ctx);
    expect(out).toMatchObject({ v: 1, taskFit: "on_task", summary: "Clear and short.", mainError: 0, level: "B1", goal: "Use an before a vowel sound." });
    expect(out.errors[0]).toEqual({
      quote: "as a engineer",
      span: { start: 7, end: 20 },
      correction: "as an engineer",
      category: "grammar",
      explanation: "An before a vowel sound.",
    });
    expect(answer.slice(out.strengths[0].span.start, out.strengths[0].span.end)).toBe("responsible for testing");
    expect(out.expressions).toEqual([{ expression: "I work as", quote: "I work as", span: { start: 0, end: 9 } }]);
  });

  it("drops a quote that is not in the text, and re-points main_error past the drop", () => {
    const out = validateWritingCheck(
      raw({
        errors: [
          { quote: "as a enginer", correction: "x", category: "grammar", explanation: "" },
          { quote: "I am responsible", correction: "I'm responsible", category: "other", explanation: "Shorter." },
        ],
        main_error: 1,
      }),
      ctx,
    );
    expect(out.errors.map((e) => e.quote)).toEqual(["I am responsible"]);
    expect(out.mainError).toBe(0);
  });

  it("gives main_error null when its error was dropped, or when it points nowhere", () => {
    expect(validateWritingCheck(raw({ errors: [{ quote: "nope", correction: "x", category: "other", explanation: "" }], main_error: 0 }), ctx).mainError).toBeNull();
    expect(validateWritingCheck(raw({ main_error: 7 }), ctx).mainError).toBeNull();
  });

  it("drops an error whose correction is empty or the same words", () => {
    const out = validateWritingCheck(
      raw({ errors: [{ quote: "I work as", correction: " i  work as ", category: "other", explanation: "" }, { quote: "testing", correction: " ", category: "other", explanation: "" }] }),
      ctx,
    );
    expect(out.errors).toEqual([]);
  });

  it("marks a repeated phrase twice only at two different places, and resolves overlaps first-wins", () => {
    const out = validateWritingCheck(
      raw({
        errors: [
          { quote: "as a engineer", correction: "as an engineer", category: "grammar", explanation: "" },
          { quote: "as a engineer", correction: "as an engineer", category: "grammar", explanation: "" },
          { quote: "a engineer in", correction: "an engineer in", category: "grammar", explanation: "" },
        ],
      }),
      ctx,
    );
    expect(out.errors.map((e) => e.span.start)).toEqual([7, 59]);
  });

  it("caps strengths and errors in the model's order", () => {
    const words = answer.split(" ");
    const many = words.map((w) => ({ quote: w, note: "n", correction: `${w}!`, category: "other" as const, explanation: "" }));
    const out = validateWritingCheck(raw({ strengths: many, errors: many }), ctx);
    expect(out.strengths).toHaveLength(MAX_STRENGTHS);
    expect(out.errors).toHaveLength(MAX_ERRORS);
    expect(out.errors[0].quote).toBe("I");
  });

  it("keeps only listed expressions, once each, matched without case or spacing", () => {
    const out = validateWritingCheck(
      raw({
        expressions_used: [
          { expression: "i work  AS", quote: "I work as" },
          { expression: "I work as", quote: "I work as" },
          { expression: "by the way", quote: "testing" },
          { expression: "I'm responsible for", quote: "not there" },
        ],
      }),
      ctx,
    );
    expect(out.expressions.map((x) => x.expression)).toEqual(["I work as"]);
  });

  it("an off-task text keeps no strengths, errors, expressions or improved version", () => {
    const out = validateWritingCheck(raw({ task_fit: "off_task", main_error: 0 }), ctx);
    expect(out).toMatchObject({ taskFit: "off_task", strengths: [], errors: [], expressions: [], improved: "", mainError: null });
    expect(out.summary).toBe("Clear and short.");
  });

  it("trims and caps free text", () => {
    const out = validateWritingCheck(raw({ summary: `  ${"a".repeat(700)} `, improved: "b".repeat(IMPROVED_MAX_LENGTH + 10) }), ctx);
    expect(out.summary.length).toBe(600);
    expect(out.summary.endsWith("…")).toBe(true);
    expect(out.improved.length).toBe(IMPROVED_MAX_LENGTH);
  });
});

describe("validateWritingCheck — upgrades (check-v2, 0313 Decision 18)", () => {
  const up = (quote: string, better = "better words", note = "You can also say this.") => ({ quote, better, note });

  it("keeps an upgrade in a sentence with no error, with its offsets", () => {
    const out = validateWritingCheck(raw({ upgrades: [up("responsible for testing", "in charge of testing")] }), ctx);
    expect(out.upgrades).toEqual([
      { quote: "responsible for testing", span: { start: 27, end: 50 }, better: "in charge of testing", note: "You can also say this." },
    ]);
  });

  it("drops one that overlaps an error, or sits in a sentence that has an error", () => {
    const out = validateWritingCheck(raw({ upgrades: [up("a engineer. I"), up("I work"), up("in Belgrade", "in the city of Belgrade")] }), ctx);
    // "I work" is in the first sentence, which holds the error; the third sentence's error is not listed.
    expect(out.upgrades.map((u) => u.quote)).toEqual(["in Belgrade"]);
  });

  it("is empty at A2 and for an off-task text, whatever the model sent", () => {
    const upgrades = [up("responsible for testing")];
    expect(validateWritingCheck(raw({ upgrades }), { ...ctx, level: "A2" }).upgrades).toEqual([]);
    expect(validateWritingCheck(raw({ upgrades, task_fit: "off_task" }), ctx).upgrades).toEqual([]);
  });

  it("keeps them for a course with no level (read as B1) and at B2", () => {
    const upgrades = [up("responsible for testing")];
    expect(validateWritingCheck(raw({ upgrades }), { ...ctx, level: null }).upgrades).toHaveLength(1);
    expect(validateWritingCheck(raw({ upgrades }), { ...ctx, level: "B2" }).upgrades).toHaveLength(1);
  });

  it("keeps at most MAX_UPGRADES, drops a missing quote, an empty note, and a better version that is the same words", () => {
    const text = "We had fun. It was very good. I was very tired. We ate a lot.";
    const c = { ...ctx, answer: text };
    const out = validateWritingCheck(
      raw({
        errors: [],
        main_error: null,
        strengths: [],
        expressions_used: [],
        upgrades: [up("not in the text"), up("had fun", "Had  FUN"), up("very good", "great", " "), up("very good", "great"), up("very tired", "exhausted"), up("ate a lot", "ate loads")],
      }),
      c,
    );
    expect(MAX_UPGRADES).toBe(2);
    expect(out.upgrades.map((u) => [u.quote, u.better])).toEqual([
      ["very good", "great"],
      ["very tired", "exhausted"],
    ]);
  });
});

describe("sentenceAround", () => {
  it("runs from after the previous stop or line break to the next one", () => {
    const t = "One two. Three four!\nFive six";
    expect(t.slice(sentenceAround(t, { start: 9, end: 14 }).start, sentenceAround(t, { start: 9, end: 14 }).end)).toBe(" Three four!");
    expect(sentenceAround(t, { start: 21, end: 25 })).toEqual({ start: 21, end: 29 });
    expect(sentenceAround(t, { start: 0, end: 3 })).toEqual({ start: 0, end: 8 });
  });
});
