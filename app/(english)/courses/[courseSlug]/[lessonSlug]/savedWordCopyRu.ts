import type { LessonCopy } from "@/app/components/lesson-player/lessonCopy";

/**
 * The Russian twin of savedWordCopy.ts, the saved panel (docs/decisions/0364). Formal «вы», pending
 * partner review. SERVER ONLY by use: sent to a signed-in learner (lessonCopyPayload.ts).
 */
export const savedWordCopyRu: LessonCopy["savedWord"] = {
  saved: "Сохранено в Словарь",
  alreadySaved: "Уже есть в Словаре",
  pending: "Перевод скоро появится",
  typeTranslation: "Или впишите свой перевод",
  translationPlaceholder: "Перевод",
  saveTranslation: "Сохранить",
  addNote: "Добавить заметку",
  noteLabel: "Заметка (необязательно)",
  saveNote: "Сохранить заметку",
  savingNote: "Сохраняем…",
  undoing: "Убираем…",
  vocabulary: "Словарь",
  cancel: "Отмена",
  editRefusals: {
    note_too_long: "Заметка длиннее 500 символов.",
    translation_too_long: "Перевод длиннее 100 символов.",
    not_found: "Этого слова больше нет в вашем Словаре.",
    unauthenticated: "Сессия закончилась, поэтому ничего не сохранилось.",
    failed: "Не удалось сохранить. Попробуйте ещё раз.",
  },
  undo: "Отменить",
  close: "Закрыть",
  play: "Послушать {phrase}",
};
