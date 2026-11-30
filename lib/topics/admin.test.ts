import { describe, expect, it } from "vitest";
import {
  cleanTopicLabel,
  isValidTopicCode,
  movedCodes,
  proposeTopicCode,
  topicDraftProblem,
  topicErrorMessage,
  toTopicRow,
  type TopicRow,
} from "./admin";

const row = (code: string, position: number, archived = false): TopicRow => ({
  code,
  labelEn: code,
  labelRu: code,
  position,
  archivedAt: archived ? "2026-11-30T00:00:00Z" : null,
  courseCount: 0,
});

describe("proposeTopicCode", () => {
  it("slugs an English label", () => {
    expect(proposeTopicCode("Movies and TV series")).toBe("movies-and-tv-series");
    expect(proposeTopicCode("  Phrasal verbs ")).toBe("phrasal-verbs");
  });
  it("gives nothing for an empty, blank or symbol-only label", () => {
    expect(proposeTopicCode("")).toBe("");
    expect(proposeTopicCode("   ")).toBe("");
    expect(proposeTopicCode("!!!")).toBe("");
  });
  it("transliterates Cyrillic, which is a usable proposal the author can edit", () => {
    expect(proposeTopicCode("Песни")).toBe("pesni");
  });
  it("keeps a label that really contains 'lesson'", () => {
    expect(proposeTopicCode("Lesson plans")).toBe("lesson-plans");
  });
  it("cuts at 40 characters without a trailing hyphen, and the result is valid", () => {
    const code = proposeTopicCode("Conversational English for people who travel a lot");
    expect(code.length).toBeLessThanOrEqual(40);
    expect(code.endsWith("-")).toBe(false);
    expect(isValidTopicCode(code)).toBe(true);
  });
});

describe("shape checks mirror the SQL CHECKs", () => {
  it("accepts and rejects codes", () => {
    for (const ok of ["ab", "travel", "phrasal-verbs", "a1-b2"]) expect(isValidTopicCode(ok), ok).toBe(true);
    for (const bad of ["a", "", "Travel", "two--hyphens", "-lead", "trail-", "with space", "x".repeat(41)]) {
      expect(isValidTopicCode(bad), bad).toBe(false);
    }
  });
  it("trims labels and bounds them 1-40", () => {
    expect(cleanTopicLabel("  Songs  ")).toBe("Songs");
    expect(cleanTopicLabel("   ")).toBeNull();
    expect(cleanTopicLabel("x".repeat(40))).not.toBeNull();
    expect(cleanTopicLabel("x".repeat(41))).toBeNull();
  });
  it("names the first problem of a draft, null for a good one", () => {
    expect(topicDraftProblem({ code: "songs", labelEn: "Songs", labelRu: "Песни" })).toBeNull();
    expect(topicDraftProblem({ code: "songs", labelEn: "Songs", labelRu: " " })).toMatch(/labels/i);
    expect(topicDraftProblem({ code: "", labelEn: "Songs", labelRu: "Песни" })).toMatch(/code/i);
  });
});

describe("movedCodes", () => {
  const rows = [row("a", 1), row("b", 2), row("c", 3)];
  it("swaps with the neighbour and returns every code", () => {
    expect(movedCodes(rows, "b", "up")).toEqual(["b", "a", "c"]);
    expect(movedCodes(rows, "b", "down")).toEqual(["a", "c", "b"]);
  });
  it("is null off either end and for an unknown or retired code", () => {
    expect(movedCodes(rows, "a", "up")).toBeNull();
    expect(movedCodes(rows, "c", "down")).toBeNull();
    expect(movedCodes(rows, "zzz", "up")).toBeNull();
    expect(movedCodes([row("a", 1), row("r", 2, true), row("c", 3)], "r", "up")).toBeNull();
  });
  it("swaps across a retired topic, which keeps its place, and keeps retired codes in the list", () => {
    const withRetired = [row("a", 1), row("r", 2, true), row("c", 3)];
    expect(movedCodes(withRetired, "c", "up")).toEqual(["c", "r", "a"]);
  });
  it("orders by position first, whatever the input order", () => {
    expect(movedCodes([row("c", 3), row("a", 1), row("b", 2)], "a", "down")).toEqual(["b", "a", "c"]);
  });
});

describe("rows and errors", () => {
  it("maps a topics_admin_list row", () => {
    expect(
      toTopicRow({ code: "songs", label_en: "Songs", label_ru: "Песни", position: 3, archived_at: null, course_count: 2 }),
    ).toEqual({ code: "songs", labelEn: "Songs", labelRu: "Песни", position: 3, archivedAt: null, courseCount: 2 });
  });
  it("has a plain message for every code the RPCs return, and a fallback", () => {
    for (const c of ["forbidden", "code_invalid", "code_taken", "label_invalid", "topic_not_found", "codes_mismatch"]) {
      expect(topicErrorMessage(c)).not.toBe("Could not save the topic.");
    }
    expect(topicErrorMessage("nope")).toBe("Could not save the topic.");
    expect(topicErrorMessage(undefined)).toBe("Could not save the topic.");
  });
});
