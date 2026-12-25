import type { LessonCopy } from "@/app/components/lesson-player/lessonCopy";

/**
 * The Russian twin of askTeacherCopy.ts (docs/decisions/0364). The attachment labels stay English
 * (`attachmentLabelsEn`): the card is what the teacher sees in Studio. Formal «вы», pending partner
 * review. SERVER ONLY by use: sent only to a student with a teacher to ask (lessonCopyPayload.ts).
 */
export const askTeacherCopyRu: LessonCopy["askTeacher"] = {
  link: "Спросить преподавателя",
  title: "Спросить преподавателя",
  description: "Преподаватель получит копию этого упражнения в нынешнем виде вместе с вашим вопросом.",
  to: "Кому",
  previewLabel: "Что увидит преподаватель",
  includeAnswer: "Приложить мой ответ",
  answerNotChecked: "Сначала проверьте ответ, если хотите его приложить.",
  composer: {
    label: "Ваш вопрос",
    bold: "Жирный",
    hint: "**жирный** · пустая строка — новый абзац",
    send: "Отправить",
    sending: "Отправляем…",
    counter: "{n} / {max}",
    failed: "Не удалось отправить. Попробуйте ещё раз.",
  },
  sentTitle: "Отправлено",
  sentBody: "Преподаватель ответит в ваших сообщениях.",
  openMessages: "Открыть переписку",
  close: "Закрыть",
  cantBuild: "Это упражнение нельзя приложить.",
};
