import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";

/**
 * Match's strings (VIS-010, docs/decisions/0347; the canvas's EN text, 0345). The learner chrome
 * follows the saved EN/RU choice with no toggle of its own, like /my. Imported by the Server
 * Component only: the player gets the resolved strings as props (0079, "Budget"). Templates use
 * `{n}`, `{total}`, `{k}`, `{en}`, `{ru}`, `{words}`.
 */
export type MatchStrings = {
  metaTitle: string;
  title: string;
  lead: string;
  boardLabel: string;
  trayLabel: string;
  hint: string;
  count: string;
  matched: string;
  wrong: string;
  doneTitle: string;
  firstTry: string;
  lookAgain: string;
  again: string;
  study: string;
  back: string;
};

export const matchCopy: Record<SurfaceLang, MatchStrings> = {
  ru: {
    metaTitle: "Пары — Alina Cher",
    title: "Пары",
    lead: "Нажмите слово, затем его перевод. Если это пара, плитки соединятся.",
    boardLabel: "Слова и переводы",
    trayLabel: "Найденные пары",
    hint: "Найдите две плитки, которые подходят друг к другу",
    count: "{n} из {total} пар",
    matched: "Да! {en} = {ru}",
    wrong: "Не пара. Попробуйте другую",
    doneTitle: "Всё сошлось!",
    firstTry: "{k} из {total} с первой попытки.",
    lookAgain: "Повторите: {words}.",
    again: "Ещё раз",
    study: "Карточки",
    back: "К квизу",
  },
  en: {
    metaTitle: "Match — Alina Cher",
    title: "Match",
    lead: "Tap a word, then its translation. If they are a pair, the tiles snap together.",
    boardLabel: "Words and translations",
    trayLabel: "Pairs found",
    hint: "Pick two tiles that belong together",
    count: "{n} of {total} pairs",
    matched: "Yes! {en} = {ru}",
    wrong: "Not a pair. Try another one",
    doneTitle: "Everything fits!",
    firstTry: "{k} of {total} on the first try.",
    lookAgain: "Look again at: {words}.",
    again: "Play again",
    study: "Study",
    back: "Back to the Quiz",
  },
};
