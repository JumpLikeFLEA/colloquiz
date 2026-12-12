import { describe, expect, it } from "vitest";
import { markRuns } from "./marks";

const err = (start: number, end: number) => ({ quote: "", span: { start, end }, correction: "", category: "grammar" as const, explanation: "" });
const str = (start: number, end: number) => ({ quote: "", span: { start, end }, note: "" });

describe("markRuns", () => {
  const body = "I go to the sea with my friends.";

  it("cuts the text into plain and marked runs that join back to the text", () => {
    const runs = markRuns(body, { errors: [err(0, 4)], strengths: [str(16, 31)] });
    expect(runs).toEqual([
      { text: "I go", mark: "error" },
      { text: " to the sea ", mark: null },
      { text: "with my friends", mark: "strength" },
      { text: ".", mark: null },
    ]);
    expect(runs.map((r) => r.text).join("")).toBe(body);
  });

  it("lets an error win over an overlapping strength", () => {
    const runs = markRuns(body, { errors: [err(2, 7)], strengths: [str(0, 4)] });
    expect(runs.filter((r) => r.mark === "strength")).toEqual([]);
    expect(runs.map((r) => r.text).join("")).toBe(body);
  });

  it("is one plain run with no marks, and nothing for an empty text", () => {
    expect(markRuns(body, { errors: [], strengths: [] })).toEqual([{ text: body, mark: null }]);
    expect(markRuns("", { errors: [], strengths: [] })).toEqual([]);
  });
});
