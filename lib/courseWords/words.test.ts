import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseCaseBlock } from "../vocabulary/caseBlock";
import {
  CourseWordsFileSchema,
  courseWordError,
  courseWordsErrorMessage,
  courseWordsListError,
  formatCourseWordsResult,
  normaliseCourseWord,
} from "./words";

// CNT-022: the cases live once, in the verify script, which asserts each against
// replace_course_words (migration 137). These read the same block and assert the lib side. A
// missing file, marker or row throws, so this never passes over zero cases.
const VERIFY = path.resolve(__dirname, "../../supabase/verify/137_course_words.sql");
const sql = readFileSync(VERIFY, "utf8");

describe("courseWordError — the cases in supabase/verify/137_course_words.sql", () => {
  const cases = parseCaseBlock(sql, "course word cases");

  it("reads the 20 rows the verify script counts", () => {
    expect(cases.length).toBe(20);
  });

  it.each(cases)("%s -> %j", (element, want) => {
    expect(courseWordError(JSON.parse(element ?? "null"))).toBe(want);
  });
});

describe("courseWordsListError", () => {
  it("accepts a good list and an empty one", () => {
    expect(courseWordsListError([{ phrase: "run", translation: "бежать" }, { phrase: "walk", translation: "идти" }])).toBeNull();
    expect(courseWordsListError([])).toBeNull();
  });

  it("refuses a non-list", () => {
    expect(courseWordsListError({ phrase: "run" })).toEqual({ error: "not_an_array" });
  });

  it("names the first bad word, 1-based", () => {
    expect(courseWordsListError([{ phrase: "run", translation: "x" }, { phrase: "walk", translation: "" }])).toEqual({
      error: "translation_empty",
      position: 2,
    });
  });

  it("finds a duplicate as the SQL does: case, curly apostrophes and edge spaces aside", () => {
    expect(
      courseWordsListError([
        { phrase: "I'd rather", translation: "x" },
        { phrase: "run", translation: "y" },
        { phrase: " i’d rather ", translation: "z" },
      ]),
    ).toEqual({ error: "duplicate", position: 3 });
  });

  it("finds a duplicate that only vocabPhrase's normalisation reveals (a trailing full stop)", () => {
    expect(courseWordsListError([{ phrase: "break the ice", translation: "x" }, { phrase: "break the ice.", translation: "y" }])).toEqual({
      error: "duplicate",
      position: 2,
    });
  });
});

describe("normaliseCourseWord", () => {
  it("normalises the phrase as a learner's word is, trims, and drops an empty note", () => {
    expect(normaliseCourseWord({ phrase: "  break   the ice. ", translation: " растопить лёд ", note: "   " })).toEqual({
      phrase: "break the ice",
      translation: "растопить лёд",
    });
    expect(normaliseCourseWord({ phrase: "run", translation: "бежать", note: " verb " })).toEqual({
      phrase: "run",
      translation: "бежать",
      note: "verb",
    });
    expect(normaliseCourseWord({ phrase: "run", translation: "бежать", note: null })).toEqual({ phrase: "run", translation: "бежать" });
  });

  it("keeps a meaning and an example, trimmed, and drops empty ones (VOC-013)", () => {
    expect(normaliseCourseWord({ phrase: "run", translation: "бежать", meaning: " to move fast ", example: " She ran. " })).toEqual({
      phrase: "run",
      translation: "бежать",
      meaning: "to move fast",
      example: "She ran.",
    });
    expect(normaliseCourseWord({ phrase: "run", translation: "бежать", meaning: "  ", example: null })).toEqual({ phrase: "run", translation: "бежать" });
  });
});

// VOC-013: the meaning and example cases, asserted against replace_course_words by
// supabase/verify/143_vocab_meaning_example.sql.
describe("courseWordError — the cases in supabase/verify/143_vocab_meaning_example.sql", () => {
  const cases = parseCaseBlock(
    readFileSync(path.resolve(__dirname, "../../supabase/verify/143_vocab_meaning_example.sql"), "utf8"),
    "course word extras cases",
  );

  it("reads the 10 rows the verify script counts", () => {
    expect(cases.length).toBe(10);
  });

  it.each(cases)("%s -> %j", (element, want) => {
    expect(courseWordError(JSON.parse(element ?? "null"))).toBe(want);
  });
});

describe("CourseWordsFileSchema", () => {
  it("parses and normalises a good list", () => {
    const r = CourseWordsFileSchema.safeParse([{ phrase: " get rid of ", translation: "избавиться", note: "phrasal verb" }]);
    expect(r.success && r.data).toEqual([{ phrase: "get rid of", translation: "избавиться", note: "phrasal verb" }]);
  });

  it("fails with the word's index and phrase in the message", () => {
    const r = CourseWordsFileSchema.safeParse([
      { phrase: "run", translation: "x" },
      { phrase: "I would rather not do that", translation: "x" },
    ]);
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(r.error.issues[0].path).toEqual([1]);
      expect(r.error.issues[0].message).toBe('a phrase has more than 5 words ("I would rather not do that")');
    }
  });
});

describe("courseWordsErrorMessage and formatCourseWordsResult", () => {
  it("reads a refusal", () => {
    expect(courseWordsErrorMessage({ error: "duplicate", position: 3 })).toMatch(/^the same phrase twice .* \(word 3\)$/);
    expect(courseWordsErrorMessage({ error: "course_not_found" })).toBe("the course does not exist");
    expect(courseWordsErrorMessage({ error: "something_new" })).toBe("something_new");
    expect(courseWordsErrorMessage(null)).toBe("unknown refusal");
  });

  it("prints every count, saying what a dry run would remove", () => {
    const lines = formatCourseWordsResult({
      ok: true, dry_run: true, prune: true, added: 1, updated: 2, unchanged: 3, skipped_edited: 4, skipped_deleted: 8, missing_from_file: 5, removed: 6, total: 7,
    });
    expect(lines).toEqual([
      "  added: 1",
      "  updated: 2",
      "  unchanged: 3",
      "  skipped (edited in Studio): 4",
      "  skipped (deleted in Studio): 8",
      "  missing from the file: 5",
      "  would be removed: 6",
      "  total in the course now: 7",
    ]);
  });
});
