import type { LessonCopy } from "@/app/components/lesson-player/lessonCopy";

/**
 * The Russian twin of contentsCopy.ts, the lesson sidebar (docs/decisions/0364). "Notebook" keeps
 * its English name, as My learning's Russian does (0362 D13). Pending partner review. SERVER ONLY
 * by use (lessonCopyPayload.ts).
 */
export const contentsCopyRu: LessonCopy["contents"] = {
  title: "Содержание урока",
  inLesson: "В этом уроке",
  course: "Курс",
  notebook: "Notebook",
  answered: "готово",
  done: "Пройден",
  signIn: "Нужен вход",
  paid: "Платный",
  scheduled: "Ещё не открыт",
  addPhrase: "Добавить фразу",
  open: "Открыть",
  openNotebook: "Открыть Notebook",
  courseToggle: ", список уроков",
};
