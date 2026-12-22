import { describe, expect, it } from "vitest";
import { parseWordsTable } from "./wordsTable";
import { markableIds, parseWordsFilter, refusedRowMessage, wordsErrorMessage } from "./studioWords";

describe("parseWordsTable", () => {
  it("reads a TSV with a header, keeping line numbers", () => {
    const t = parseWordsTable("phrase\ttranslation\tnote\nbreak the ice\tрастопить лёд\tidiom\nrun\tбежать\n");
    expect(t.delimiter).toBe("\t");
    expect(t.hadHeader).toBe(true);
    expect(t.rows).toEqual([
      { phrase: "break the ice", translation: "растопить лёд", note: "idiom", meaning: "", example: "" },
      { phrase: "run", translation: "бежать", note: "", meaning: "", example: "" },
    ]);
    expect(t.lines).toEqual([2, 3]);
  });

  it("reads a comma CSV with quotes, commas, quotes and line breaks inside cells", () => {
    const t = parseWordsTable('get rid of,"избавиться, отделаться","say ""bye""\nto it"\r\nrun,бежать,');
    expect(t.delimiter).toBe(",");
    expect(t.hadHeader).toBe(false);
    expect(t.rows).toEqual([
      { phrase: "get rid of", translation: "избавиться, отделаться", note: 'say "bye"\nto it', meaning: "", example: "" },
      { phrase: "run", translation: "бежать", note: "", meaning: "", example: "" },
    ]);
    // The second record starts after the line break inside the quoted note.
    expect(t.lines).toEqual([1, 3]);
  });

  it("takes ; when it outnumbers , (Excel in a Russian locale)", () => {
    const t = parseWordsTable("make up;помириться, выдумать;\nrun;бежать;");
    expect(t.delimiter).toBe(";");
    expect(t.rows[0]).toEqual({ phrase: "make up", translation: "помириться, выдумать", note: "", meaning: "", example: "" });
  });

  it("drops a BOM, skips blank lines, keeps a phrase with no translation", () => {
    const t = parseWordsTable("﻿Phrase,Translation\n\nbare phrase\n  ,  \nrun,бежать");
    expect(t.hadHeader).toBe(true);
    expect(t.rows).toEqual([
      { phrase: "bare phrase", translation: "", note: "", meaning: "", example: "" },
      { phrase: "run", translation: "бежать", note: "", meaning: "", example: "" },
    ]);
    expect(t.lines).toEqual([3, 5]);
  });

  it("normalises the phrase as a learner's word is normalised, and flags extra cells", () => {
    const t = parseWordsTable("  break   the ice  \tx\n run \ty\tz\tm\te\textra");
    expect(t.rows.map((r) => r.phrase)).toEqual(["break the ice", "run"]);
    expect(t.extraCells).toEqual([2]);
  });

  it("reads the meaning and the example, the fourth and fifth columns (VOC-013)", () => {
    const t = parseWordsTable('phrase,translation,note,meaning,example\nrun,бежать,,to move fast on foot,"I run, every day."\nwalk,идти');
    expect(t.hadHeader).toBe(true);
    expect(t.rows).toEqual([
      { phrase: "run", translation: "бежать", note: "", meaning: "to move fast on foot", example: "I run, every day." },
      { phrase: "walk", translation: "идти", note: "", meaning: "", example: "" },
    ]);
    expect(t.extraCells).toEqual([]);
  });

  it("reads an empty file as no rows", () => {
    expect(parseWordsTable("").rows).toEqual([]);
    expect(parseWordsTable("phrase,translation\n").rows).toEqual([]);
  });

  it("only treats the first row as a header", () => {
    const t = parseWordsTable("run,бежать\nphrase,фраза");
    expect(t.hadHeader).toBe(false);
    expect(t.rows.map((r) => r.phrase)).toEqual(["run", "phrase"]);
  });
});

describe("studioWords", () => {
  it("reads a filter, defaulting to all", () => {
    expect(parseWordsFilter("missing")).toBe("missing");
    expect(parseWordsFilter("unchecked")).toBe("unchecked");
    expect(parseWordsFilter("nope")).toBe("all");
    expect(parseWordsFilter(undefined)).toBe("all");
  });

  it("says what a refusal means", () => {
    expect(wordsErrorMessage("too_many_words")).toBe("The phrase is longer than 5 words.");
    expect(wordsErrorMessage("ERR:42501")).toBe("Something went wrong.");
    expect(wordsErrorMessage(undefined)).toBe("Something went wrong.");
    expect(refusedRowMessage("duplicate")).toBe("The same phrase is on an earlier row.");
    expect(refusedRowMessage("note_too_long")).toBe("The note is longer than 500 characters.");
    expect(wordsErrorMessage("meaning_too_long")).toBe("The meaning is longer than 60 characters.");
    expect(wordsErrorMessage("example_too_long")).toBe("The example is longer than 120 characters.");
  });

  it("marks only unchecked words with a translation", () => {
    expect(
      markableIds([
        { id: "a", checked: false, translation: "альфа" },
        { id: "b", checked: true, translation: "бета" },
        { id: "c", checked: false, translation: null },
        { id: "d", checked: false, translation: "" },
        { id: "e", checked: false, translation: "эпсилон" },
      ]),
    ).toEqual(["a", "e"]);
    expect(markableIds([])).toEqual([]);
  });
});
