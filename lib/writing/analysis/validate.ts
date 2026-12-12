import { findQuoteSpan, TEXT_MAX_LENGTH } from "../../voice/analysis/validate";
import type { AnalysisLevel } from "../../voice/analysis/level";
import type { RawWritingCheck, Span, StoredWritingCheck } from "./schema";

/**
 * Model output is checked before it is stored, by voice's rules (docs/decisions/0156 "Model output
 * is checked before it is shown"; WRITE-008, 0313). Pure; the pipeline calls it between Claude and
 * writing_check_finish.
 *
 * - A quote is kept only if it occurs in the text the model saw (request.ts promptSafeText of the
 *   checked text, which has the same length as the stored text, so offsets are into either).
 * - Items of one list that overlap are resolved in the model's order: the first stays.
 * - At most MAX_STRENGTHS strengths and MAX_ERRORS errors are kept, in the model's order;
 *   `mainError` is re-pointed after drops, and null when its error was dropped.
 * - An expression is kept only if it is one the lesson listed, once.
 * - A text the model judged `off_task` keeps no strengths, errors, expressions or improved version:
 *   an answer to another question earns no corrections (0262's rule for voice).
 * - Nothing is rewritten, escaped or stripped beyond trimming and length caps; the view renders
 *   text, never HTML.
 */

export const MAX_STRENGTHS = 3;
export const MAX_ERRORS = 6;
/** The improved version is the learner's text corrected, so it may be a little longer than the 4,000 they wrote. */
export const IMPROVED_MAX_LENGTH = 5000;

export type WritingValidateContext = {
  /** The text the model saw (promptSafeText of the checked text). */
  answer: string;
  /** The lesson's expressions the request listed. */
  expressionsListed: readonly string[];
  level: AnalysisLevel | null;
};

function clamp(text: string, max: number = TEXT_MAX_LENGTH): string {
  const t = text.trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

export function validateWritingCheck(raw: RawWritingCheck, ctx: WritingValidateContext): StoredWritingCheck {
  const offTask = raw.task_fit === "off_task";

  const strengths: StoredWritingCheck["strengths"] = [];
  const strengthSpans: Span[] = [];
  for (const s of offTask ? [] : raw.strengths) {
    if (strengths.length >= MAX_STRENGTHS) break;
    const span = findQuoteSpan(ctx.answer, s.quote, strengthSpans);
    if (!span || !s.note.trim()) continue;
    strengthSpans.push(span);
    strengths.push({ quote: ctx.answer.slice(span.start, span.end), span, note: clamp(s.note) });
  }

  const errors: StoredWritingCheck["errors"] = [];
  const errorSpans: Span[] = [];
  let mainError: number | null = null;
  (offTask ? [] : raw.errors).forEach((e, i) => {
    if (errors.length >= MAX_ERRORS) return;
    const span = findQuoteSpan(ctx.answer, e.quote, errorSpans);
    const correction = e.correction.trim();
    if (!span || !correction) return;
    const quote = ctx.answer.slice(span.start, span.end);
    if (norm(correction) === norm(quote)) return;
    errorSpans.push(span);
    if (raw.main_error === i) mainError = errors.length;
    errors.push({ quote, span, correction: clamp(correction), category: e.category, explanation: clamp(e.explanation) });
  });

  const listed = new Map(ctx.expressionsListed.map((x) => [norm(x), x]));
  const expressions: StoredWritingCheck["expressions"] = [];
  const expressionSpans: Span[] = [];
  for (const x of offTask ? [] : raw.expressions_used) {
    const expression = listed.get(norm(x.expression));
    if (!expression || expressions.some((k) => k.expression === expression)) continue;
    const span = findQuoteSpan(ctx.answer, x.quote, expressionSpans);
    if (!span) continue;
    expressionSpans.push(span);
    expressions.push({ expression, quote: ctx.answer.slice(span.start, span.end), span });
  }

  return {
    v: 1,
    taskFit: raw.task_fit,
    summary: clamp(raw.summary),
    strengths,
    errors,
    mainError,
    expressions,
    improved: offTask ? "" : clamp(raw.improved, IMPROVED_MAX_LENGTH),
    goal: clamp(raw.goal),
    level: ctx.level,
  };
}
