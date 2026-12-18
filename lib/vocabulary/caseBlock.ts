/**
 * VOC-002 (docs/decisions/0332 section 3, "Parity, proved once"): reads a marked block of SQL
 * `VALUES` rows out of a verify script, so a lib test can assert the same cases the SQL asserts.
 *
 *   -- <name>: begin
 *     ('get rid of', NULL),
 *     (U&'a\00A0b', 'too_many_words')
 *   -- <name>: end
 *
 * Each row is two values, each `NULL`, a plain literal (`''` is a quote) or a `U&'...'` literal
 * (`\XXXX` and `\+XXXXXX` are code points, `\\` a backslash). Blank lines and `--` comment lines are skipped.
 * It throws, never returns an empty list: a missing marker, an unreadable line, or a block with
 * no rows is an error, because a parity check over zero cases proves nothing.
 */
export type CaseRow = [string | null, string | null];

const LITERAL = String.raw`NULL|U&'(?:[^']|'')*'|'(?:[^']|'')*'`;
const ROW = new RegExp(String.raw`^\s*\(\s*(${LITERAL})\s*,\s*(${LITERAL})\s*\)\s*,?\s*$`);

function literal(src: string): string | null {
  if (src === "NULL") return null;
  if (src.startsWith("U&")) {
    const body = src.slice(3, -1).replace(/''/g, "'");
    return body.replace(/\\(\\|\+[0-9A-Fa-f]{6}|[0-9A-Fa-f]{4})/g, (_m, g: string) =>
      g === "\\" ? "\\" : String.fromCodePoint(parseInt(g.replace("+", ""), 16)),
    );
  }
  return src.slice(1, -1).replace(/''/g, "'");
}

export function parseCaseBlock(sql: string, name: string): CaseRow[] {
  const lines = sql.split(/\r?\n/);
  const begin = lines.findIndex((l) => l.trim() === `-- ${name}: begin`);
  const end = lines.findIndex((l) => l.trim() === `-- ${name}: end`);
  if (begin < 0) throw new Error(`case block "${name}": no begin marker`);
  if (end < 0 || end < begin) throw new Error(`case block "${name}": no end marker after the begin marker`);
  const rows: CaseRow[] = [];
  for (const line of lines.slice(begin + 1, end)) {
    const t = line.trim();
    if (t === "" || t.startsWith("--")) continue;
    const m = ROW.exec(line);
    if (!m) throw new Error(`case block "${name}": unreadable line: ${line}`);
    rows.push([literal(m[1]), literal(m[2])]);
  }
  if (rows.length === 0) throw new Error(`case block "${name}": no rows`);
  return rows;
}
