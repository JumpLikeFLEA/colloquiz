import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseCaseBlock } from "./caseBlock";
import { phraseError, phraseWordCount, vocabContext, vocabPhrase } from "./phrase";

// VOC-002 (docs/decisions/0332 section 3, "Parity, proved once"): the cases live once, in the
// verify script, which asserts them against vocab_phrase_error and _vocab_space. These read the
// same blocks and assert the lib side. A missing file, marker or row throws, so this never
// passes over zero cases.
const VERIFY = path.resolve(__dirname, "../../supabase/verify/136_vocabulary.sql");
const sql = readFileSync(VERIFY, "utf8");

describe("phraseError — the cases in supabase/verify/136_vocabulary.sql", () => {
  const cases = parseCaseBlock(sql, "vocab phrase cases");

  it("reads at least the rows of 0332's table, and the 27 the verify script counts", () => {
    expect(cases.length).toBeGreaterThanOrEqual(9);
    expect(cases.length).toBe(27);
  });

  it.each(cases)("%j -> %j", (phrase, want) => {
    expect(phraseError(phrase ?? "")).toBe(want);
  });
});

describe("vocabContext — the cases in supabase/verify/136_vocabulary.sql", () => {
  const cases = parseCaseBlock(sql, "vocab context cases");

  it("reads the 5 rows the verify script counts", () => {
    expect(cases.length).toBe(5);
  });

  it.each(cases)("%j -> %j", (raw, want) => {
    expect(vocabContext(raw ?? "")).toBe(want);
  });
});

describe("vocabPhrase", () => {
  it("collapses whitespace and trims the edges and a trailing full stop, as selectionPhrase does", () => {
    expect(vocabPhrase("  break\n the  ice. ")).toBe("break the ice");
    expect(vocabPhrase("«get rid of»")).toBe("get rid of");
  });

  it("keeps ? ! … and an ellipsis typed as three", () => {
    expect(vocabPhrase("really?")).toBe("really?");
    expect(vocabPhrase("well...")).toBe("well...");
  });

  it("does not apply the 200-character limit; the word rule refuses it instead", () => {
    const long = "a".repeat(250);
    expect(vocabPhrase(long)).toBe(long);
    expect(phraseError(long)).toBe("too_long");
  });
});

describe("phraseWordCount", () => {
  it("counts what the rule counts: punctuation-only tokens are not words, hyphens do not split", () => {
    expect(["get rid of", "well-known", "well — known", "—", "", "  I'd   rather not ", "a b c d e f"].map(phraseWordCount)).toEqual([
      3, 1, 2, 0, 0, 3, 6,
    ]);
  });

  it("agrees with phraseError at the five-word line", () => {
    expect([phraseWordCount("a b c d e"), phraseError("a b c d e")]).toEqual([5, null]);
    expect([phraseWordCount("a b c d e f"), phraseError("a b c d e f")]).toEqual([6, "too_many_words"]);
  });
});
