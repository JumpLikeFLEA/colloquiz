import type { StoredWritingCheck } from "./schema";

/**
 * The learner's text cut into runs for the check's view (WRITE-010): errors and strengths marked,
 * everything else plain. Pure. The spans were checked against this text (view.ts), and validate.ts
 * keeps no overlap inside a list; where an error and a strength overlap, the error wins and the
 * strength is left unmarked, so no run is drawn twice.
 */

export type MarkRun = { text: string; mark: "error" | "strength" | null };

export function markRuns(body: string, check: Pick<StoredWritingCheck, "errors" | "strengths">): MarkRun[] {
  const marks: { start: number; end: number; mark: "error" | "strength" }[] = [];
  const free = (s: number, e: number) => marks.every((m) => e <= m.start || s >= m.end);
  for (const x of check.errors) if (free(x.span.start, x.span.end)) marks.push({ ...x.span, mark: "error" });
  for (const x of check.strengths) if (free(x.span.start, x.span.end)) marks.push({ ...x.span, mark: "strength" });
  marks.sort((a, b) => a.start - b.start);

  const runs: MarkRun[] = [];
  let at = 0;
  for (const m of marks) {
    if (m.start < at || m.end > body.length) continue;
    if (m.start > at) runs.push({ text: body.slice(at, m.start), mark: null });
    runs.push({ text: body.slice(m.start, m.end), mark: m.mark });
    at = m.end;
  }
  if (at < body.length) runs.push({ text: body.slice(at), mark: null });
  return runs;
}
