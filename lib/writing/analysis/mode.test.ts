import { describe, expect, it } from "vitest";
import { DEFAULT_WRITING_ANALYSIS_MODEL, parseWritingAnalysisMode, writingAnalysisModel } from "./mode";

describe("parseWritingAnalysisMode (0313 Decision 7)", () => {
  it("is on only for on, in any case, and off for anything else", () => {
    expect(parseWritingAnalysisMode("on")).toBe("on");
    expect(parseWritingAnalysisMode(" ON ")).toBe("on");
    for (const v of [undefined, null, "", "off", "paused", "true", "1", "onn"]) expect(parseWritingAnalysisMode(v)).toBe("off");
  });
});

describe("writingAnalysisModel", () => {
  it("reads WRITING_ANALYSIS_MODEL, else the voice default", () => {
    expect(writingAnalysisModel({ WRITING_ANALYSIS_MODEL: " m " })).toBe("m");
    expect(writingAnalysisModel({ WRITING_ANALYSIS_MODEL: "  " })).toBe(DEFAULT_WRITING_ANALYSIS_MODEL);
    expect(writingAnalysisModel({})).toBe("claude-sonnet-5-5");
  });
});
