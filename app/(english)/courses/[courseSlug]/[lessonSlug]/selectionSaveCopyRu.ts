import type { LessonCopy } from "@/app/components/lesson-player/lessonCopy";

/**
 * The Russian twin of selectionSaveCopy.ts, the Save chip (docs/decisions/0364). Vocabulary is
 * «Словарь», as the Notebook's Russian says (0362 D13). Formal «вы», pending partner review.
 * SERVER ONLY by use: sent to a signed-in learner (lessonCopyPayload.ts). lessonNoteCopyRu.ts reads
 * the save refusals from here, as the English dialog does, so the two cannot drift.
 */
export const saveRefusalsRu: LessonCopy["selectionSave"]["saveRefusals"] = {
  word_cap: "Словарь заполнен: в нём 1000 слов. Удалите какие-нибудь, чтобы сохранить новые.",
  not_readable: "Этот урок сейчас вам недоступен, поэтому фраза не сохранилась.",
  unauthenticated: "Сессия закончилась, поэтому фраза не сохранилась.",
  not_allowed: "С этого аккаунта нельзя сохранять слова.",
  failed: "Не удалось сохранить. Попробуйте ещё раз.",
};

export const selectionSaveCopyRu: LessonCopy["selectionSave"] = {
  save: "В словарь",
  saving: "Сохраняем…",
  overLimit: "Выберите до 5 слов",
  undo: "Отменить",
  removed: "Убрано из Словаря",
  full: { title: "Словарь заполнен", body: "В нём 1000 слов. Удалите какие-нибудь, чтобы сохранить новые.", open: "Открыть Словарь" },
  close: "Закрыть",
  signIn: "Войти снова",
  saveRefusals: saveRefusalsRu,
  undoRefusals: {
    unauthenticated: "Сессия закончилась, поэтому фраза не убрана.",
    failed: "Не удалось убрать. Попробуйте ещё раз.",
  },
  addPhrase: "Добавить фразу",
};
