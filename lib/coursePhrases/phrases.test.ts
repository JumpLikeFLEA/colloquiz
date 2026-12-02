import { describe, expect, it } from "vitest";
import { CoursePhrasesFileSchema, replacePhrasesErrorMessage } from "./phrases";

const p = (text: string, chip = text.slice(0, 24)) => ({ text, chip });
const four = [p("No way!"), p("You bought a food truck?", "A food truck?"), p("Tell me everything."), p("That's amazing!")];

describe("CoursePhrasesFileSchema", () => {
  it("accepts 4 and 5 phrases, trimmed (positive control)", () => {
    const parsed = CoursePhrasesFileSchema.parse([...four.slice(0, 3), p("  Spaces around  ", " Spaces ")]);
    expect(parsed[3]).toEqual({ text: "Spaces around", chip: "Spaces" });
    expect(CoursePhrasesFileSchema.safeParse([...four, p("Fifth one")]).success).toBe(true);
    expect(CoursePhrasesFileSchema.safeParse([...four.slice(0, 3), p("x".repeat(80), "y".repeat(24))]).success).toBe(true);
  });

  it("refuses 3 and 6 phrases", () => {
    expect(CoursePhrasesFileSchema.safeParse(four.slice(0, 3)).success).toBe(false);
    expect(CoursePhrasesFileSchema.safeParse([...four, p("Five"), p("Six")]).success).toBe(false);
  });

  it("refuses each rule the SQL enforces", () => {
    const bad = (last: unknown) => CoursePhrasesFileSchema.safeParse([...four.slice(0, 3), last]).success;
    expect(bad(p("x".repeat(81), "x"))).toBe(false);
    expect(bad(p("ok", "y".repeat(25)))).toBe(false);
    expect(bad(p("one\ntwo", "one"))).toBe(false);
    expect(bad(p("   ", "a"))).toBe(false);
    expect(bad({ text: "no chip" })).toBe(false);
    expect(bad({ text: "extra", chip: "extra", label: "x" })).toBe(false);
  });

  it("refuses the same phrase twice, case and spaces aside", () => {
    const r = CoursePhrasesFileSchema.safeParse([...four.slice(0, 3), p(" no WAY! ", "dup")]);
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual([3, "text"]);
  });
});

describe("replacePhrasesErrorMessage", () => {
  it("names the refusal and its position", () => {
    expect(replacePhrasesErrorMessage({ error: "chip_too_long", position: 2 })).toBe(
      "a chip is longer than 24 characters or has a line break (phrase 2)",
    );
    expect(replacePhrasesErrorMessage({ error: "too_few" })).toBe("fewer than 4 phrases");
    expect(replacePhrasesErrorMessage({ error: "mystery" })).toBe("mystery");
    expect(replacePhrasesErrorMessage(null)).toBe("unknown refusal");
  });
});
