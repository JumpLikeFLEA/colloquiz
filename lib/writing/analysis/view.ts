import { ANALYSIS_LEVELS, ERROR_CATEGORIES, TASK_FITS, type Span, type StoredWritingCheck } from "./schema";

/**
 * What the card is told about one AI check (WRITE-008/010, docs/decisions/0313), read from a
 * writing_checks row under the learner's own session (migration 129's owner policy and column
 * grant). Pure and client-safe: the status route and the lesson page build it, the card renders it.
 *
 * The stored result is read leniently and trusted for nothing: an item whose span does not cut
 * exactly its quote out of the checked text is dropped, so the view can never mark the wrong words.
 */

export const CHECK_STATUSES = ["pending", "analysing", "done", "failed"] as const;
export type CheckStatus = (typeof CHECK_STATUSES)[number];

export type WritingCheckView = {
  id: string;
  status: CheckStatus;
  /** The text as it was checked. */
  body: string;
  /** Only when `status` is done and the stored result reads. */
  result: StoredWritingCheck | null;
  /**
   * The result's opening line (WRITE-012), worded and split on the server by headlineText.ts so its
   * strings never reach the browser. Null with no result, and on a view read straight from a row.
   */
  headline: HeadlineParts | null;
};

/** A headline as sent to the card: its first sentence, and the rest ("" when there is none). */
export type HeadlineParts = { lead: string; rest: string };

function headlinePartsOf(v: unknown): HeadlineParts | null {
  const o = obj(v);
  return o && str(o.lead) && str(o.rest) !== null ? { lead: o.lead as string, rest: o.rest as string } : null;
}

/**
 * What the lesson page hands the writing cards while WRITING_ANALYSIS_MODE is on (WRITE-010). Its
 * presence is the switch: the card offers the check and the player hides the example (0313
 * Decisions 4 and 7).
 */
export type WritingCheckContext = {
  /** Set for a signed-in learner; null for a visitor and in the author's preview, who get the sign-in line. */
  lessonId: string | null;
  /** The lesson's public path, for the sign-in link's `next`; null when there is nowhere to return. */
  signInNext: string | null;
  /** The learner's check per writing block (checkForBlock), when they have one. */
  checks: Record<string, WritingCheckView>;
};

/** The columns the views need, for a `.select(...)` on writing_checks. */
export const CHECK_VIEW_COLUMNS = "id, block_id, status, body, result, created_at, updated_at";

const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const obj = (v: unknown): Record<string, unknown> | null =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const oneOf = <T extends string>(list: readonly T[], v: unknown): T | null =>
  typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : null;

function spanOf(v: unknown, body: string, quote: string): Span | null {
  const s = obj(v);
  const start = s?.start;
  const end = s?.end;
  if (typeof start !== "number" || typeof end !== "number" || !Number.isInteger(start) || !Number.isInteger(end)) return null;
  if (start < 0 || end > body.length || start >= end) return null;
  // The stored quote is the safe-text slice; `<` and `>` became spaces there (request.ts).
  return body.slice(start, end).replace(/[<>]/g, " ") === quote ? { start, end } : null;
}

export function parseStoredWritingCheck(raw: unknown, body: string): StoredWritingCheck | null {
  const r = obj(raw);
  if (!r || r.v !== 1) return null;
  const taskFit = oneOf(TASK_FITS, r.taskFit);
  const summary = str(r.summary);
  if (!taskFit || summary === null) return null;

  const strengths: StoredWritingCheck["strengths"] = [];
  for (const x of arr(r.strengths)) {
    const o = obj(x);
    const quote = str(o?.quote);
    const note = str(o?.note);
    const span = quote === null ? null : spanOf(o?.span, body, quote);
    if (quote && note && span) strengths.push({ quote, note, span });
  }

  const errors: StoredWritingCheck["errors"] = [];
  let mainError: number | null = null;
  arr(r.errors).forEach((x, i) => {
    const o = obj(x);
    const quote = str(o?.quote);
    const correction = str(o?.correction);
    const explanation = str(o?.explanation) ?? "";
    const category = oneOf(ERROR_CATEGORIES, o?.category) ?? "other";
    const span = quote === null ? null : spanOf(o?.span, body, quote);
    if (!quote || !correction || !span) return;
    if (r.mainError === i) mainError = errors.length;
    errors.push({ quote, correction, explanation, category, span });
  });

  const expressions: StoredWritingCheck["expressions"] = [];
  for (const x of arr(r.expressions)) {
    const o = obj(x);
    const expression = str(o?.expression);
    const quote = str(o?.quote);
    const span = quote === null ? null : spanOf(o?.span, body, quote);
    if (expression && quote && span) expressions.push({ expression, quote, span });
  }

  // check-v2 (0313 Decision 18); a check-v1 result has none.
  const upgrades: StoredWritingCheck["upgrades"] = [];
  for (const x of arr(r.upgrades)) {
    const o = obj(x);
    const quote = str(o?.quote);
    const better = str(o?.better);
    const note = str(o?.note);
    const span = quote === null ? null : spanOf(o?.span, body, quote);
    if (quote && better && note && span) upgrades.push({ quote, better, note, span });
  }

  return {
    v: 1,
    taskFit,
    summary,
    strengths,
    errors,
    mainError,
    expressions,
    upgrades,
    improved: str(r.improved) ?? "",
    goal: str(r.goal) ?? "",
    level: oneOf(ANALYSIS_LEVELS, r.level),
  };
}

/**
 * One writing_checks row (CHECK_VIEW_COLUMNS) to the view; null for a row that does not read. A row
 * has no headline: the server adds it (headlineText.ts withHeadline). The card reads the status
 * route's view back through here too, and keeps the headline the server sent.
 */
export function toCheckView(row: unknown): WritingCheckView | null {
  const r = obj(row);
  const id = str(r?.id);
  const status = oneOf(CHECK_STATUSES, r?.status);
  const body = str(r?.body);
  if (!r || !id || !status || body === null) return null;
  const result = status === "done" ? parseStoredWritingCheck(r.result, body) : null;
  return { id, status, body, result, headline: result ? headlinePartsOf(r.headline) : null };
}

/**
 * The check a card shows for its task, from the learner's rows for the lesson: the newest one that
 * is not failed (migration 129 allows one), else the newest failed one, so a failure is shown and
 * can be retried. Rows of other blocks are ignored.
 */
export function checkForBlock(rows: readonly unknown[], blockId: string): WritingCheckView | null {
  const mine = rows
    .map((row) => ({ row: obj(row), view: toCheckView(row) }))
    .filter((x) => x.view && x.row?.block_id === blockId)
    .sort((a, b) => String(b.row?.created_at ?? "").localeCompare(String(a.row?.created_at ?? "")));
  return (mine.find((x) => x.view!.status !== "failed") ?? mine[0])?.view ?? null;
}
