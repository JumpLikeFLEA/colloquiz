/**
 * PROG-015 (docs/decisions/0242) — the lesson's two ways into the notebook: under a finished AI
 * feedback, and on the course-complete card. In English; the Russian is ./notebookLinkCopyRu.ts
 * (docs/decisions/0364). Its own module so it ships only in those two lazy chunks
 * (VoiceAnalysisPanel, CourseAwareCompletion), never in a lesson's first load.
 */
export const notebookLinkCopy = {
  afterCourse: "The phrases you said in this course are saved in your notebook.",
  open: "Open notebook",
} as const;
