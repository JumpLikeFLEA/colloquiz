import type { QuizMode } from "./modes";

export const QUIZ_PATH = "/my/quiz";

/** The hub with a course chosen (`?course=`); All courses is the bare path. */
export function quizHref(courseId: string | null): string {
  return courseId === null ? QUIZ_PATH : `${QUIZ_PATH}?${new URLSearchParams({ course: courseId }).toString()}`;
}

/** A mode's route, carrying the hub's course filter. The routes are VOC-008 to VOC-010's. */
export function quizModeHref(mode: QuizMode, courseId: string | null): string {
  return courseId === null ? `${QUIZ_PATH}/${mode}` : `${QUIZ_PATH}/${mode}?${new URLSearchParams({ course: courseId }).toString()}`;
}

/** Study's route. `again` plays every word in the filter, not only the ones still being learned (0331 section 14). */
export function studyHref(courseId: string | null, again = false): string {
  const q = new URLSearchParams();
  if (courseId !== null) q.set("course", courseId);
  if (again) q.set("again", "1");
  const s = q.toString();
  return s === "" ? `${QUIZ_PATH}/study` : `${QUIZ_PATH}/study?${s}`;
}
