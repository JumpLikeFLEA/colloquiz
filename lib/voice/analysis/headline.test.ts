import { describe, expect, it } from "vitest";
import { headlineKey } from "./headline";

const a = (over: Partial<Parameters<typeof headlineKey>[0]> = {}) => ({
  kind: "first" as const,
  goal: null,
  goalReached: null,
  ...over,
});
const reached = (status: "reached" | "partly" | "not_yet") => ({ status, note: "n" });

describe("headlineKey", () => {
  it("a first take: with a goal it is the start, without one just nice work", () => {
    expect(headlineKey(a({ goal: "Do X." }))).toBe("goodStart");
    expect(headlineKey(a())).toBe("niceWork");
  });

  it("a partly-done task asks to finish it, whatever else is stored", () => {
    expect(headlineKey(a({ taskFit: "partly", goal: "Do X." }))).toBe("finishTask");
  });

  it("an interim praises only as far as the first goal was reached", () => {
    expect(headlineKey(a({ kind: "interim", goalReached: reached("reached") }))).toBe("bigStep");
    expect(headlineKey(a({ kind: "interim", goalReached: reached("partly") }))).toBe("gettingThere");
    expect(headlineKey(a({ kind: "interim", goalReached: reached("not_yet") }))).toBe("progress");
    expect(headlineKey(a({ kind: "interim" }))).toBe("progress");
  });

  it("a final is named as the final recording", () => {
    expect(headlineKey(a({ kind: "final", goalReached: reached("not_yet") }))).toBe("finalRecording");
  });
});
