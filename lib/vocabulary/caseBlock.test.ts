import { describe, expect, it } from "vitest";
import { parseCaseBlock } from "./caseBlock";

const block = (body: string) => `x\n-- cases: begin\n${body}\n-- cases: end\ny`;

describe("parseCaseBlock", () => {
  it("reads plain, NULL and U& literals, skipping blank and comment lines", () => {
    const rows = parseCaseBlock(
      block("  ('it''s', NULL),\n\n  -- a comment\n  (U&'a\\00A0b', 'too_long'),\n  (U&'\\+01F600', U&'x\\\\y')"),
      "cases",
    );
    expect(rows).toEqual([
      ["it's", null],
      ["a b", "too_long"],
      ["\u{1F600}", "x\\y"],
    ]);
  });

  // Positive controls for "never passes over zero cases" (0332 section 3).
  it("throws on a block with the markers and no rows", () => {
    expect(() => parseCaseBlock(block("\n  -- only a comment\n"), "cases")).toThrow(/no rows/);
  });

  it("throws on a begin marker with no end marker", () => {
    expect(() => parseCaseBlock("-- cases: begin\n  ('a', NULL)\n", "cases")).toThrow(/no end marker/);
  });

  it("throws when the block is missing", () => {
    expect(() => parseCaseBlock("SELECT 1;", "cases")).toThrow(/no begin marker/);
  });

  it("throws on a line it cannot read rather than skipping it", () => {
    expect(() => parseCaseBlock(block("  ('a', NULL) -- trailing"), "cases")).toThrow(/unreadable line/);
  });
});
