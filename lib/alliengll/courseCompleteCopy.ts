/**
 * PROG-008 (docs/decisions/0209) — the course-complete card's strings, in English; the Russian is
 * ./courseCompleteCopyRu.ts (docs/decisions/0364). Two numbers, never blended; the share text
 * carries no score (0209 Decision 5). Its own module, out of copy.ts: only the card's lazy chunk
 * (CourseAwareCompletion) imports it, so a lesson's first load carries none of it (0364 "Budget").
 */
export const courseCompleteCopy = {
  courseComplete: "Course complete",
  courseLessons: "Lessons completed",
  courseAverage: "Average score",
  thisLesson: "This lesson",
  nextCourse: "Next course",
  share: "Share",
  shareCopied: "Link copied",
  shareText: "I finished this course on Floyd",
} as const;
