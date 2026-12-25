import type { LessonCopy } from "@/app/components/lesson-player/lessonCopy";

/**
 * The Russian twin of writingCopy.ts (docs/decisions/0364): the writing card and the states of its
 * AI check before a result. Formal «вы» (the A2 result box, RESULT_RU in writingCopy.ts, keeps its
 * «ты», 0313 D17). Pending partner review. SERVER ONLY by use: sent with a lesson that has a
 * writing task (lessonCopyPayload.ts); no Client Component imports it.
 */
export const writingCopyRu: LessonCopy["writing"] = {
  label: "Письменное задание",
  answerLabel: "Ваш ответ",
  placeholder: "Напишите ответ здесь…",
  practiceNote: "Практика: ответ остаётся на этом устройстве.",
  counter: "{n} / {max}",
  sendNoteCohort: "Ваш ответ получат авторы курса. Его можно изменить и отправить снова, пока не придёт отзыв.",
  sendNoteLinked: "Ваш ответ получит ваш преподаватель. Его можно изменить и отправить снова, пока не придёт отзыв.",
  send: "Отправить",
  sending: "Отправляем…",
  sendAgain: "Отправить снова",
  retry: "Попробовать ещё раз",
  sentWaiting: "Отправлено. Ждём отзыва.",
  unsent: "Есть изменения, которые ещё не отправлены.",
  sendError: "Не удалось отправить ответ. Проверьте соединение и попробуйте ещё раз.",
  refused: "Сейчас это задание отправить нельзя. Ответ остаётся на этом устройстве.",
  feedbackHeading: "Отзыв",
  locked: "Вы получили отзыв, поэтому ответ больше нельзя изменить.",
  check: {
    button: "Проверить с ИИ",
    note: "Одна ИИ-проверка на задание. Проверяется текст в том виде, в каком он сейчас.",
    checking: "Читаем ваш текст…",
    stalled: "Это занимает больше времени, чем обычно. Загляните сюда через несколько минут: отзыв будет здесь.",
    failed: "Не получилось проверить ваш текст. Это не считается в ваш лимит.",
    unreadable: "Не получилось показать этот отзыв.",
    retry: "Попробовать ещё раз",
    error: "Не удалось начать проверку. Проверьте соединение и попробуйте ещё раз.",
    dailyCap: "ИИ-проверки на сегодня закончились. Снова проверить можно после {time}.",
    dailyCapLater: "ИИ-проверки на сегодня закончились. Попробуйте завтра.",
    off: "ИИ-отзыв сейчас выключен. Ваш текст остаётся на этом устройстве.",
    signInBody: "Войдите, чтобы проверить текст и получить на него ИИ-отзыв.",
    signInCta: "Войти и проверить",
    signInNote: "Вы вернётесь к этому заданию. Текст остаётся на этом устройстве.",
  },
};
