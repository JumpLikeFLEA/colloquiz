import type { LessonCopy } from "@/app/components/lesson-player/lessonCopy";
import { saveRefusalsRu } from "./selectionSaveCopyRu";

/**
 * The Russian twin of lessonNoteCopy.ts, the "Add a phrase" dialog (docs/decisions/0364). Formal
 * «вы», pending partner review. SERVER ONLY by use: sent to a signed-in learner
 * (lessonCopyPayload.ts).
 */
export const lessonNoteCopyRu: LessonCopy["lessonNote"] = {
  title: "Добавить фразу",
  lead: "Сохраните фразу из этого урока в Словарь.",
  from: "Из:",
  added: "Добавлено в Словарь",
  alreadySaved: "Уже есть в Словаре",
  openNotebook: "Открыть Notebook",
  addAnother: "Добавить ещё",
  close: "Закрыть",
  signIn: "Войти снова",
  form: {
    phraseLabel: "Фраза",
    phraseHint: "До 5 слов и 40 символов.",
    noteLabel: "Заметка (необязательно)",
    noteHint: "До 500 символов. В Словаре может быть до 1000 слов.",
    save: "Сохранить",
    saving: "Сохраняем…",
    errors: {
      empty: "Напишите фразу.",
      too_long: "Фраза длиннее 40 символов.",
      too_many_words: "Выберите до 5 слов.",
      note_too_long: "Заметка длиннее 500 символов.",
      ...saveRefusalsRu,
    },
  },
};
