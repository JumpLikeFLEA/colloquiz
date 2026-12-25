import type { LessonCopy } from "@/app/components/lesson-player/lessonCopy";

/** The Russian twin of courseCompleteCopy.ts (docs/decisions/0364), pending partner review. SERVER ONLY by use. */
export const courseCompleteCopyRu: LessonCopy["courseComplete"] = {
  courseComplete: "Курс пройден",
  courseLessons: "Пройдено уроков",
  courseAverage: "Средний результат",
  thisLesson: "Этот урок",
  nextCourse: "Следующий курс",
  share: "Поделиться",
  shareCopied: "Ссылка скопирована",
  shareText: "Курс пройден на Floyd.",
};
