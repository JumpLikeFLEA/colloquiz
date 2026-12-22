import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseCaseBlock } from "./caseBlock";
import { cleanExample, cleanMeaning, exampleError, extrasText, meaningError, VOCAB_EXAMPLE_MAX, VOCAB_MEANING_MAX } from "./extras";

// VOC-013: the cases live once, in the verify script, which asserts each against
// vocab_meaning_error / vocab_example_error (migration 143). A missing file, marker or row
// throws, so this never passes over zero cases.
const root = path.resolve(__dirname, "../..");
const verify = readFileSync(path.join(root, "supabase/verify/143_vocab_meaning_example.sql"), "utf8");
const migration = readFileSync(path.join(root, "supabase/migrations/143_vocab_meaning_example.sql"), "utf8");

describe("the limits match migration 143", () => {
  it.each([
    ["vocab_meaning_max", VOCAB_MEANING_MAX],
    ["vocab_example_max", VOCAB_EXAMPLE_MAX],
  ])("%s() is %i", (fn, n) => {
    const m = new RegExp(`FUNCTION ${fn}\\(\\)[\\s\\S]*?SELECT (\\d+)`).exec(migration);
    expect(m, `${fn} not found in the migration`).not.toBeNull();
    expect(Number(m![1])).toBe(n);
  });

  it("the column CHECKs carry the same numbers", () => {
    expect(migration.match(/char_length\(meaning\) BETWEEN 1 AND (\d+)/g)?.every((s) => s.endsWith(` ${VOCAB_MEANING_MAX}`))).toBe(true);
    expect(migration.match(/char_length\(example\) BETWEEN 1 AND (\d+)/g)?.every((s) => s.endsWith(` ${VOCAB_EXAMPLE_MAX}`))).toBe(true);
  });
});

describe("meaningError / exampleError — the cases in supabase/verify/143_vocab_meaning_example.sql", () => {
  const cases = parseCaseBlock(verify, "extras cases");

  it("reads the 20 rows the verify script counts", () => {
    expect(cases.length).toBe(20);
  });

  it.each(cases)("%s -> %j", (element, want) => {
    const e = JSON.parse(element ?? "null") as { meaning?: string | null; example?: string | null; phrase?: string; context?: string | null };
    const got = "meaning" in e ? meaningError(e.meaning) : exampleError(e.example, e.phrase ?? "", e.context ?? null);
    expect(got).toBe(want);
  });
});

describe("extrasText", () => {
  it("runs whitespace to one space and trims", () => {
    expect(extrasText("  to  be\thappy ")).toBe("to be happy");
  });
  it("is null for nothing usable", () => {
    expect(extrasText(null)).toBeNull();
    expect(extrasText(undefined)).toBeNull();
    expect(extrasText("   ")).toBeNull();
    expect(extrasText("a\nb")).toBeNull();
  });
});

describe("cleanMeaning / cleanExample", () => {
  it("keeps a good value, normalised", () => {
    expect(cleanMeaning(" extremely  happy ")).toBe("extremely happy");
    expect(cleanExample("We should hang  out.", "hang out", null)).toBe("We should hang out.");
  });
  it("drops a bad value, never truncates", () => {
    expect(cleanMeaning("a".repeat(VOCAB_MEANING_MAX + 1))).toBeNull();
    expect(cleanExample("She ran home.", "run", null)).toBeNull();
    expect(cleanExample("x".repeat(VOCAB_EXAMPLE_MAX) + " run", "run", null)).toBeNull();
  });
  it("compares the phrase as its phrase_key: typographic apostrophe and case aside", () => {
    expect(cleanExample("Sorry, I DIDN’T CATCH THAT.", "didn't catch that", null)).toBe("Sorry, I DIDN’T CATCH THAT.");
  });
  it("matches a Cyrillic neighbour as a letter, as [:alnum:] does", () => {
    expect(exampleError("бrun", "run", null)).toBe("phrase_missing");
  });
});
