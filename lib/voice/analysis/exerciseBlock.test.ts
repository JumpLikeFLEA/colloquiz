import { describe, expect, it } from "vitest";
import { isExerciseTake } from "./exerciseBlock";

const voice = (id: string, extra: Record<string, unknown> = {}) => ({ id, kind: "task", type: "voice", ...extra });

describe("isExerciseTake (0261 Decision 6)", () => {
  it("is true for the take's block when it carries singleCheck true", () => {
    expect(isExerciseTake([voice("a"), voice("ex", { singleCheck: true })], "ex")).toBe(true);
  });

  it("is false for a weekly or compare task in the same document (control)", () => {
    const doc = [voice("ex", { singleCheck: true }), voice("w"), voice("b", { compare: "before" })];
    expect(isExerciseTake(doc, "w")).toBe(false);
    expect(isExerciseTake(doc, "b")).toBe(false);
  });

  it("reads a string \"true\" as SQL's ->> does", () => {
    expect(isExerciseTake([voice("ex", { singleCheck: "true" })], "ex")).toBe(true);
  });

  it("is false for a missing block, a non-array document, false, or a non-voice block", () => {
    expect(isExerciseTake([voice("ex", { singleCheck: true })], "gone")).toBe(false);
    expect(isExerciseTake({ blocks: [] }, "ex")).toBe(false);
    expect(isExerciseTake(null, "ex")).toBe(false);
    expect(isExerciseTake([voice("ex", { singleCheck: false })], "ex")).toBe(false);
    expect(isExerciseTake([{ id: "ex", kind: "theory", type: "prose", singleCheck: true }], "ex")).toBe(false);
  });
});
