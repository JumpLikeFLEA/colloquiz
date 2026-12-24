import { WORDS_TABLE_COLUMNS } from "./wordsTable";

/**
 * VOC-014 (docs/decisions/0359): a course's whole word list as the CSV file the Studio import
 * reads back (`parseWordsTable`, wordsTable.ts), so the partner can fix it in a spreadsheet and
 * import it again. RFC 4180: a header row with the five columns, a comma between cells, CRLF
 * between records; a cell is quoted only when it holds a comma, a double quote, CR or LF, and a
 * double quote inside it is doubled. A null is an empty cell, which the import reads as "keep the
 * stored value" (143's COALESCE), so a file imported back unchanged changes nothing.
 *
 * Values are written as stored: no formula escaping, no prefix. A leading ' or = is the
 * phrase's own text ('cause), and escaping it would break the exact round trip (0359).
 * A UTF-8 byte-order mark first, so Excel reads the Cyrillic; the import drops it.
 */

const BOM = String.fromCharCode(0xfeff);

export type WordsCsvRow = {
  phrase: string;
  translation: string | null;
  note: string | null;
  meaning: string | null;
  example: string | null;
};

function cell(value: string | null): string {
  if (value === null) return "";
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function wordsCsv(rows: readonly WordsCsvRow[]): string {
  const records = [WORDS_TABLE_COLUMNS.join(",")];
  for (const r of rows) records.push(WORDS_TABLE_COLUMNS.map((c) => cell(r[c])).join(","));
  return `${BOM}${records.join("\r\n")}`;
}

/** A slug safe inside a quoted Content-Disposition filename: letters, digits, - and _. */
const SAFE_SLUG = /^[a-z0-9][a-z0-9_-]{0,99}$/i;

/** `<slug>-words-YYYY-MM-DD.csv` (the UTC date of `now`), or `course-words-<date>.csv` without a usable slug. */
export function wordsCsvFileName(slug: string | null | undefined, now: Date): string {
  const date = now.toISOString().slice(0, 10);
  return typeof slug === "string" && SAFE_SLUG.test(slug) ? `${slug}-words-${date}.csv` : `course-words-${date}.csv`;
}
