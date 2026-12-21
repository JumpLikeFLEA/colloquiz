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
