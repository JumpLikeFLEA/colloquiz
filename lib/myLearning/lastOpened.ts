/**
 * docs/decisions/0362: which course the learner opened last. One `lesson_opens` row per (learner,
 * lesson) (056), read newest first with its lesson's course; this keeps the first, i.e. the latest,
 * time per course. Pure.
 */
export type OpenRow = { last_opened_at: string; lessons: { course_id: string } | { course_id: string }[] | null };

export function latestOpenByCourse(rows: readonly OpenRow[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const r of rows) {
    const lesson = Array.isArray(r.lessons) ? r.lessons[0] : r.lessons;
    if (lesson && !out.has(lesson.course_id)) out.set(lesson.course_id, r.last_opened_at);
  }
  return out;
}
