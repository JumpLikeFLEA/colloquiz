import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";

/**
 * Match's strings (VOC-010, docs/decisions/0344). The learner chrome follows the saved EN/RU choice
 * with no toggle of its own, like /my. Imported by the Server Component only: the player gets the
 * resolved strings as props (0079, "Budget"). Templates use `{time}`, `{n}`, `{best}`.
 */
export type MatchStrings = {
  metaTitle: string;
  title: string;
  lead: string;
  englishColumn: string;
  russianColumn: string;
  boardLabel: string;
  timeLabel: string;
  penalty: string;
  best: string;
  noBest: string;
  hint: string;
  selected: string;
  matched: string;
  wrong: string;
  doneTitle: string;
  doneLead: string;
  penaltyLine: string;
  newBest: string;
  notBest: string;
  bestNotKept: string;
  again: string;
  study: string;
  back: string;
};

export const matchCopy: Record<SurfaceLang, MatchStrings> = {
  ru: {
    metaTitle: "Пары — Alina Cher",
    title: "Пары",
    lead: "Шесть пар из ваших слов. Нажмите слово слева, затем его перевод справа. Ошибка добавляет секунду. Рекорд хранится только в этом браузере.",
    englishColumn: "English",
    russianColumn: "Русский",
    boardLabel: "Слова и переводы",
    timeLabel: "Время",
    penalty: "Штраф: +{n} с",
    best: "Рекорд: {best}",
    noBest: "Рекорда пока нет",
    hint: "Выберите слово слева.",
    selected: "Выбрано: {word}. Теперь выберите перевод справа.",
    matched: "Верно!",
    wrong: "Не то. +1 с",
    doneTitle: "Готово: {time}",
    doneLead: "Время с учётом штрафа. Отметки в карточках не изменились.",
    penaltyLine: "Ошибок: {n}, штраф +{n} с",
    newBest: "Новый рекорд!",
    notBest: "Рекорд: {best}",
    bestNotKept: "Рекорд не сохранён: браузер не даёт записать данные.",
    again: "Ещё раз",
    study: "Карточки",
    back: "К квизу",
  },
  en: {
    metaTitle: "Match — Alina Cher",
    title: "Match",
    lead: "Six pairs from your words. Tap a word on the left, then its translation on the right. A wrong tap adds a second. Your best is kept in this browser only.",
    englishColumn: "English",
    russianColumn: "Русский",
    boardLabel: "Words and translations",
    timeLabel: "Time",
    penalty: "Penalty: +{n} s",
    best: "Best: {best}",
    noBest: "No best yet",
    hint: "Pick a word on the left.",
    selected: "Selected: {word}. Now pick its translation on the right.",
    matched: "Matched!",
    wrong: "Not that one. +1 s",
    doneTitle: "Done: {time}",
    doneLead: "The time includes the penalty. What you marked in Study is unchanged.",
    penaltyLine: "{n} wrong, +{n} s",
    newBest: "New best!",
    notBest: "Best: {best}",
    bestNotKept: "Your best could not be saved: this browser blocks storage.",
    again: "Play again",
    study: "Study",
    back: "Back to the Quiz",
  },
};
