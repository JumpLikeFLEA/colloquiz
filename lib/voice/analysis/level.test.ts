import { afterEach, describe, expect, it } from "vitest";
import { analysisLevel, instructionReadsLevel } from "./level";
import { VOICE_ANALYSIS_INSTRUCTION_VERSIONS } from "./instructions";

describe("analysisLevel (0261 Decision 7)", () => {
  it("keeps A2, B1 and B2", () => {
    expect(["A2", "B1", "B2"].map(analysisLevel)).toEqual(["A2", "B1", "B2"]);
  });
  it("pitches A1 at A2, and C1 and C2 at B2", () => {
    expect(analysisLevel("A1")).toBe("A2");
    expect(analysisLevel("C1")).toBe("B2");
    expect(analysisLevel("C2")).toBe("B2");
  });
  it("gives null for anything that is not a CEFR level", () => {
    for (const v of [null, undefined, "", "b1", "B3", 2]) expect(analysisLevel(v)).toBeNull();
  });
});

describe("instructionReadsLevel", () => {
  const saved = { ...VOICE_ANALYSIS_INSTRUCTION_VERSIONS };
  afterEach(() => Object.assign(VOICE_ANALYSIS_INSTRUCTION_VERSIONS, saved));

  it("is false for v1 and true for any later version (control beside denial)", () => {
    VOICE_ANALYSIS_INSTRUCTION_VERSIONS.first = "v1";
    expect(instructionReadsLevel("first")).toBe(false);
    VOICE_ANALYSIS_INSTRUCTION_VERSIONS.first = "v2";
    expect(instructionReadsLevel("first")).toBe(true);
    VOICE_ANALYSIS_INSTRUCTION_VERSIONS.first = "v10";
    expect(instructionReadsLevel("first")).toBe(true);
  });
  it("is false for a version label it cannot read", () => {
    VOICE_ANALYSIS_INSTRUCTION_VERSIONS.final = "draft";
    expect(instructionReadsLevel("final")).toBe(false);
  });
});
