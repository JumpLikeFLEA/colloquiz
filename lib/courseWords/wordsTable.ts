import { vocabPhrase } from "../vocabulary/phrase";

/**
 * AUTH-031 (docs/decisions/0337): a word list file for the Studio import, read in the browser.
 * Columns: phrase, translation, note, meaning, example (VOC-013 added the last two, migration
 * 143; all but the phrase may be empty or absent, so a three-column file still reads). One row per
 * line; the SQL (`studio_course_words_import`, migration 139, 143) decides which rows are refused
 * and why,
 * so this only splits the file into rows and keeps each row's line number for the preview.
 *
 * The delimiter is guessed from the first line: a tab if it has one (a TSV, or cells pasted
 * from a spreadsheet), else whichever of ";" and "," occurs more often outside quotes. Excel
 * set to a Russian locale saves "CSV" with ";", which is why ";" is accepted at all.
 * Quoting is RFC 4180: a cell in double quotes may hold the delimiter, line breaks and "" for
 * a quote. A first row whose first cell is "phrase" (any case) is a header and skipped. Blank
 * lines are skipped. A byte-order mark is dropped.
 */

/** `studio_course_words_import`'s row cap (139). */
export const WORDS_IMPORT_MAX_ROWS = 10000;

export type WordsTableRow = { phrase: string; translation: string; note: string; meaning: string; example: string };

/** The columns, in file order. */
export const WORDS_TABLE_COLUMNS = ["phrase", "translation", "note", "meaning", "example"] as const;

export type WordsTable = {
  delimiter: "\t" | ";" | ",";
  /** The rows as they will be sent, in file order. */
  rows: WordsTableRow[];
  /** rows[i]'s line number in the file, 1-based (the SQL's `position` i+1 maps to lines[i]). */
  lines: number[];
  /** Rows with more than five cells: the extra cells are dropped, these line numbers say where. */
  extraCells: number[];
  hadHeader: boolean;
};

function guessDelimiter(text: string): WordsTable["delimiter"] {
  let semi = 0;
  let comma = 0;
  let quoted = false;
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && (ch === "\n" || ch === "\r")) break;
    else if (!quoted && ch === "\t") return "\t";
    else if (!quoted && ch === ";") semi++;
    else if (!quoted && ch === ",") comma++;
  }
  return semi > comma ? ";" : ",";
}

/** Every record of the file as its cells, with the line each record starts on. */
function records(text: string, delimiter: string): { cells: string[]; line: number }[] {
  const out: { cells: string[]; line: number }[] = [];
  let cells: string[] = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let start = 1;
  let i = 0;
  const endRecord = () => {
    cells.push(cell);
    out.push({ cells, line: start });
    cells = [];
    cell = "";
  };
  while (i < text.length) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 2;
        continue;
      }
      if (ch === '"') quoted = false;
      else {
        if (ch === "\n") line++;
        cell += ch;
      }
      i++;
      continue;
    }
    if (ch === '"' && cell === "") quoted = true;
    else if (ch === delimiter) {
      cells.push(cell);
      cell = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      endRecord();
      line++;
      start = line;
    } else cell += ch;
    i++;
  }
  if (cell !== "" || cells.length > 0) endRecord();
  return out;
}

export function parseWordsTable(raw: string): WordsTable {
  const text = raw.replace(/^﻿/, "");
  const delimiter = guessDelimiter(text);
  const rows: WordsTableRow[] = [];
  const lines: number[] = [];
  const extraCells: number[] = [];
  let hadHeader = false;
  let first = true;
  for (const r of records(text, delimiter)) {
    if (r.cells.every((c) => c.trim() === "")) continue;
    if (first) {
      first = false;
      if (r.cells[0].trim().toLowerCase() === "phrase") {
        hadHeader = true;
        continue;
      }
    }
    if (r.cells.length > WORDS_TABLE_COLUMNS.length) extraCells.push(r.line);
    rows.push({
      phrase: vocabPhrase(r.cells[0]),
      translation: r.cells[1] ?? "",
      note: r.cells[2] ?? "",
      meaning: r.cells[3] ?? "",
      example: r.cells[4] ?? "",
    });
    lines.push(r.line);
  }
  return { delimiter, rows, lines, extraCells, hadHeader };
}
