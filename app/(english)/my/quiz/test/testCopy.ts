import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";

/**
 * The Test's strings (VOC-009, docs/decisions/0343). The learner chrome follows the saved EN/RU
 * choice with no toggle of its own, like /my. Imported by the Server Component only: the player gets
 * the resolved strings as props (0079, "Budget"). Templates use `{n}`, `{m}`, `{phrase}`, `{answer}`.
 */
export type TestStrings = {
  metaTitle: string;
  title: string;
  lead: string;
  progress: string;
  pickEnRu: string;
  pickRuEn: string;
  gap: string;
  gapHint: string;
  type: string;
  tf: string;
  trueLabel: string;
  falseLabel: string;
  answerLabel: string;
  check: string;
  next: string;
  seeScore: string;
  right: string;
  wrongAnswer: string;
  wrongTf: string;
  empty: string;
  scoreTitle: string;
  scoreLead: string;
  reviewTitle: string;
  yourAnswer: string;
  again: string;
  study: string;
  back: string;
  optionsLabel: string;
};

export const testCopy: Record<SurfaceLang, TestStrings> = {
  ru: {
    metaTitle: "Тест — Alina Cher",
    title: "Тест",
    lead: "До десяти вопросов по вашим словам. Результат нигде не сохраняется и не меняет ваши отметки в карточках.",
    progress: "Вопрос {n} из {m}",
    pickEnRu: "Что это значит?",
    pickRuEn: "Как это по-английски?",
    gap: "Вставьте пропущенное слово",
    gapHint: "Подсказка: {hint}",
    type: "Напишите по-английски",
    tf: "Верно или нет?",
    trueLabel: "Верно",
    falseLabel: "Неверно",
    answerLabel: "Ваш ответ по-английски",
    check: "Проверить",
    next: "Дальше",
    seeScore: "Результат",
    right: "Верно!",
    wrongAnswer: "Не совсем. Ответ: {answer}",
    wrongTf: "Не совсем. {phrase} — это {answer}",
    empty: "(пусто)",
    scoreTitle: "Верно: {n} из {m}",
    scoreLead: "Этот результат не сохраняется.",
    reviewTitle: "Разбор ошибок",
    yourAnswer: "Ваш ответ",
    again: "Пройти ещё раз",
    study: "Карточки",
    back: "К квизу",
    optionsLabel: "Варианты ответа",
  },
  en: {
    metaTitle: "Test — Alina Cher",
    title: "Test",
    lead: "Up to ten questions on your words. The score is not saved and never changes what you marked in Study.",
    progress: "Question {n} of {m}",
    pickEnRu: "What does this mean?",
    pickRuEn: "How do you say it in English?",
    gap: "Fill the gap",
    gapHint: "Hint: {hint}",
    type: "Type the English for this Russian",
    tf: "True or false?",
    trueLabel: "True",
    falseLabel: "False",
    answerLabel: "Your answer in English",
    check: "Check",
    next: "Next",
    seeScore: "See the score",
    right: "Correct!",
    wrongAnswer: "Not quite. The answer is {answer}",
    wrongTf: "Not quite. {phrase} means {answer}",
    empty: "(blank)",
    scoreTitle: "{n} of {m} correct",
    scoreLead: "This score is not saved.",
    reviewTitle: "What to review",
    yourAnswer: "Your answer",
    again: "Test again",
    study: "Study",
    back: "Back to the Quiz",
    optionsLabel: "Answer options",
  },
};
