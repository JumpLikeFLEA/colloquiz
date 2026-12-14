import { UUID_RE } from "../../ids";
/**
 * The author's list of AI writing checks (docs/decisions/0314), the voice list's twin
 * (lib/voice/analysis/studioList.ts, whose URL filters, query string and page size it reuses: the
 * two lists filter by the same course and page). Pure: the shape of a list row. Who may see which
 * row is decided in SQL (migration 130's editor policy: finished checks made after its cutoff on a
 * course the caller edits); nothing here is a permission.
 */

export type WritingCheckListRow = {
  checkId: string;
  userId: string;
  courseId: string;
  lessonId: string;
  blockId: string;
  /** When the learner pressed the button. */
  checkedAt: string;
};

const str = (v: unknown) => (typeof v === "string" && v !== "" ? v : null);

/** One row of the list query, or null when it is not the shape asked for. */
export function toWritingCheckListRow(raw: unknown): WritingCheckListRow | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const checkId = str(r.id);
  const userId = str(r.user_id);
  const courseId = str(r.course_id);
  const lessonId = str(r.lesson_id);
  const blockId = str(r.block_id);
  const checkedAt = str(r.created_at);
  if (!checkId || !userId || !courseId || !lessonId || !blockId || !checkedAt) return null;
  return { checkId, userId, courseId, lessonId, blockId, checkedAt };
}

/** A route param that can be a check id; anything else is a 404 without a database read. */
export function isCheckId(v: string): boolean {
  return UUID_RE.test(v);
}
