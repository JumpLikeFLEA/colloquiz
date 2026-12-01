import { describe, expect, it } from "vitest";
import { coursePhraseErrorMessage, CoursePhrasesInputSchema, phraseErrors, toPhrasePayload } from "./phrases";

const row = (text: string, label = "") => ({ text, label });

describe("phraseErrors", () => {
  it("passes good rows (positive control)", () => {
    expect(phraseErrors([row("No way!"), row("  To go.  ", " Coffee "), row("x".repeat(80), "y".repeat(24))])).toEqual([null, null, null]);
  });

  it("marks each rule the SQL enforces", () => {
    expect(phraseErrors([row("   ")])).toEqual(["empty"]);
    expect(phraseErrors([row("x".repeat(81))])).toEqual(["too_long"]);
    expect(phraseErrors([row("one\ntwo")])).toEqual(["too_long"]);
    expect(phraseErrors([row("ok", "y".repeat(25))])).toEqual(["label_too_long"]);
  });

  it("marks the later of two equal phrases, case and spaces aside", () => {
    expect(phraseErrors([row("Hello"), row("World"), row(" hello ")])).toEqual([null, null, "duplicate"]);
  });
});

describe("toPhrasePayload", () => {
  it("trims, and sends a blank label as null", () => {
    expect(toPhrasePayload([row("  Hi  ", "  "), row("To go.", " Coffee ")])).toEqual([
      { text: "Hi", label: null },
      { text: "To go.", label: "Coffee" },
    ]);
  });
});

describe("CoursePhrasesInputSchema", () => {
  const courseId = "00000000-0000-4000-8000-000000000001";
  it("accepts up to five and refuses six", () => {
    const five = Array.from({ length: 5 }, (_, i) => ({ text: `p${i}`, label: null }));
    expect(CoursePhrasesInputSchema.safeParse({ courseId, phrases: five }).success).toBe(true);
    expect(CoursePhrasesInputSchema.safeParse({ courseId, phrases: [...five, { text: "six" }] }).success).toBe(false);
  });
  it("refuses a course id that is not a uuid", () => {
    expect(CoursePhrasesInputSchema.safeParse({ courseId: "x", phrases: [] }).success).toBe(false);
  });
});

describe("coursePhraseErrorMessage", () => {
  it("names each SQL refusal and falls back for an unknown one", () => {
    for (const code of ["forbidden", "course_not_found", "invalid_shape", "too_many", "empty", "too_long", "label_too_long", "duplicate"]) {
      expect(coursePhraseErrorMessage(code)).not.toBe("Could not save the phrases.");
    }
    expect(coursePhraseErrorMessage("nope")).toBe("Could not save the phrases.");
    expect(coursePhraseErrorMessage(undefined)).toBe("Could not save the phrases.");
  });
});
