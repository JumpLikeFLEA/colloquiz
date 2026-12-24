import { describe, expect, it } from "vitest";
import { parseWordsTable } from "./wordsTable";
import { wordsCsv, wordsCsvFileName, type WordsCsvRow } from "./wordsCsv";

const BOM = String.fromCharCode(0xfeff);

const rows: WordsCsvRow[] = [
  { phrase: "by the way", translation: "кстати, между прочим", note: null, meaning: "used to add something", example: "By the way, I'm late." },
  { phrase: "a \"white\" lie", translation: "«ложь во благо»", note: 'He said "no", twice.', meaning: null, example: null },
  { phrase: "on second thought", translation: "если подумать", note: "line one\nline two\r\nline three", meaning: null, example: null },
  { phrase: "just in case", translation: "на всякий случай; про запас", note: null, meaning: null, example: null },
  { phrase: "because", translation: "'cause — разговорное", note: "'cause I said so", meaning: "=for the reason that", example: null },
  { phrase: "declutter", translation: null, note: null, meaning: null, example: null },
];

/** What the import reads a null as: an empty cell. */
const asRead = (r: WordsCsvRow) => ({
  phrase: r.phrase,
  translation: r.translation ?? "",
  note: r.note ?? "",
  meaning: r.meaning ?? "",
  example: r.example ?? "",
});

describe("wordsCsv", () => {
  it("reads back through the import's parser as the same rows, with a header and the comma", () => {
    const parsed = parseWordsTable(wordsCsv(rows));
    expect(parsed.hadHeader).toBe(true);
    expect(parsed.delimiter).toBe(",");
    expect(parsed.extraCells).toEqual([]);
    expect(parsed.rows).toEqual(rows.map(asRead));
  });

  it("writes a BOM, the header, CRLF between records, and quotes only the cells that need it", () => {
    const text = wordsCsv(rows.slice(0, 2));
    expect(text).toBe(
      [
        BOM + "phrase,translation,note,meaning,example",
        'by the way,"кстати, между прочим",,used to add something,"By the way, I\'m late."',
        '"a ""white"" lie",«ложь во благо»,"He said ""no"", twice.",,',
      ].join("\r\n"),
    );
    const bytes = new TextEncoder().encode(text);
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  });

  it("keeps a multi-line note's own breaks inside quotes, and a ; or a leading ' or = unquoted and unescaped", () => {
    const text = wordsCsv(rows.slice(2));
    expect(text).toContain('on second thought,если подумать,"line one\nline two\r\nline three",,');
    expect(text).toContain("just in case,на всякий случай; про запас,,,");
    expect(text).toContain("because,'cause — разговорное,'cause I said so,=for the reason that,");
    expect(text.endsWith("declutter,,,,")).toBe(true);
  });

  it("is the header alone for an empty list", () => {
    expect(wordsCsv([])).toBe(BOM + "phrase,translation,note,meaning,example");
    expect(parseWordsTable(wordsCsv([])).rows).toEqual([]);
  });
});

describe("wordsCsvFileName", () => {
  const now = new Date("2026-12-24T23:30:00Z");

  it("is the slug and the UTC date", () => {
    expect(wordsCsvFileName("small-talk", now)).toBe("small-talk-words-2026-12-24.csv");
  });

  it("falls back to course-words when the slug is missing or not filename-safe", () => {
    expect(wordsCsvFileName(null, now)).toBe("course-words-2026-12-24.csv");
    expect(wordsCsvFileName(undefined, now)).toBe("course-words-2026-12-24.csv");
    expect(wordsCsvFileName("", now)).toBe("course-words-2026-12-24.csv");
    expect(wordsCsvFileName('a"b', now)).toBe("course-words-2026-12-24.csv");
    expect(wordsCsvFileName("курс", now)).toBe("course-words-2026-12-24.csv");
  });
});
