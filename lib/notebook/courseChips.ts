import { newestFirst } from "./newest";
import type { FixEntry, ReadableCourse } from "./types";
import type { VocabCourse } from "./vocabulary";

export type CourseChip = { courseId: string; title: string | null };

/**
 * One chip per course with a row in either part (VOC-006, 0340): the fixes' courses newest first,
 * then Vocabulary's (`my_vocabulary`'s first-page `courses`, in its order). The current title when
 * readable, else the newest stored one. A word with no course (typed on the notebook page, or one
 * whose course was deleted) is under All courses only.
 */
export function courseChips(
  fixes: readonly FixEntry[],
  vocabCourses: readonly VocabCourse[],
  courses: ReadonlyMap<string, ReadableCourse>,
): CourseChip[] {
  const stored = new Map<string, string | null>();
  for (const e of newestFirst(fixes, (x) => x.createdAt)) {
    if (e.courseId && !stored.has(e.courseId)) stored.set(e.courseId, e.courseTitle);
  }
  for (const c of vocabCourses) if (!stored.has(c.courseId)) stored.set(c.courseId, c.title);
  return [...stored].map(([courseId, title]) => ({ courseId, title: courses.get(courseId)?.title ?? title }));
}

/** `?course=` (a course id), allow-listed against the chips: anything else is All courses (null). */
export function parseCourse(raw: unknown, chips: readonly CourseChip[]): string | null {
  return chips.find((c) => c.courseId === raw)?.courseId ?? null;
}
