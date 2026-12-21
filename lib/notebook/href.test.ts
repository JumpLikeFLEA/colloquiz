import { describe, expect, it } from "vitest";
import { notebookHref } from "./href";
import { NOTEBOOK_TABS, parseTab } from "./tabs";

describe("notebookHref", () => {
  it("leaves the defaults out", () => {
    expect(notebookHref("vocabulary", null)).toBe("/my/notebook");
  });

  it("carries the filters", () => {
    expect(notebookHref("fixes", "c1")).toBe("/my/notebook?tab=fixes&course=c1");
    expect(notebookHref("vocabulary", "c1")).toBe("/my/notebook?course=c1");
    expect(notebookHref("vocabulary", null, "2026-12-20T10:00:00+00:00_x")).toBe(
      "/my/notebook?before=2026-12-20T10%3A00%3A00%2B00%3A00_x",
    );
  });

  it("a page cursor belongs to Vocabulary only", () => {
    expect(notebookHref("fixes", null, "a_b")).toBe("/my/notebook?tab=fixes");
  });

  it("round-trips every tab through parseTab", () => {
    for (const tab of NOTEBOOK_TABS) {
      expect(parseTab(new URL(notebookHref(tab, null), "http://x").searchParams.get("tab"))).toBe(tab);
    }
  });
});

describe("parseTab", () => {
  it("Fixes, else Vocabulary: the retired tabs land on Vocabulary", () => {
    expect(["fixes", "vocabulary", "phrases", "to-try", "x", undefined, ["fixes"], null].map(parseTab)).toEqual([
      "fixes", "vocabulary", "vocabulary", "vocabulary", "vocabulary", "vocabulary", "vocabulary", "vocabulary",
    ]);
  });
});
