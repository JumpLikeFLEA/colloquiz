import type { NotebookTake } from "./types";

/**
 * The record's numbers (0235 "The record numbers"; VOC-006, docs/decisions/0340). Never filtered by
 * course.
 *
 * Lessons completed counts the learner's completion rows (`get_course_attempt_summary`, 075), an
 * archived or unpublished lesson's included. Recordings sent counts tasks recorded: one
 * `voice_submissions` row per slot, however often it was sent, purged takes included. Words saved
 * is `my_vocabulary`'s total over every course (0332 4.1), imported long notes included. Phrases
 * said is gone with the said rows (VOC-012, 141).
 */
export type CompletionRow = { courseId: string; lessonSlug: string; complete: boolean };

export type NotebookRecord = {
  lessonsCompleted: number;
  recordingsSent: number;
  wordsSaved: number;
};

export function notebookRecord(
  completion: readonly CompletionRow[],
  takes: readonly Pick<NotebookTake, "id">[],
  wordsSaved: number,
): NotebookRecord {
  return {
    // A slug is unique in its course, archived lessons included (043's lessons_course_slug_idx).
    lessonsCompleted: new Set(completion.filter((c) => c.complete).map((c) => `${c.courseId}/${c.lessonSlug}`)).size,
    recordingsSent: new Set(takes.map((t) => t.id)).size,
    wordsSaved,
  };
}
