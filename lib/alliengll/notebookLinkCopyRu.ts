import type { LessonCopy } from "@/app/components/lesson-player/lessonCopy";

/** The Russian twin of notebookLinkCopy.ts (docs/decisions/0364); "Notebook" keeps its name (0362 D13). SERVER ONLY by use. */
export const notebookLinkCopyRu: LessonCopy["notebookLink"] = {
  afterCourse: "Фразы, которые вы сказали в этом курсе, сохранены в блокноте.",
  open: "Открыть Notebook",
};
