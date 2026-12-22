import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { pluralize } from "@/lib/pluralCategory";

/**
 * Study's strings (VOC-008, docs/decisions/0342; redesigned by VIS-011, 0348, from the owner's
 * canvas of 0345). The learner chrome follows the saved EN/RU choice with no toggle of its own, like
 * /my. Imported by the Server Component only: the player gets the resolved strings as props, so no
 * copy module reaches the client bundle (0079, "Budget"). Templates use `{round}`, `{n}`, `{m}` and
 * `{list}`.
 */
export type StudyStrings = {
  metaTitle: string;
  title: string;
  lead: string;
  flipHint: string;
  /** The card's accessible name ends with this on the front. */
  flipLabel: string;
  /** VOC-004: ▶'s name on the front. */
  play: string;
  /** The announcement's prefix when the back appears. */
  sideBack: string;
  learning: string;
  know: string;
  round: string;
  position: string;
  saveFailed: string;
  roundDone: string;
  stillLearning: string;
  startRound: string;
  doneTitle: string;
  doneLead: (known: number) => string;
  studyAgain: string;
  takeTest: string;
  backToQuiz: string;
  progressLabel: string;
};

const ru = (n: number) => pluralize(n, "ru", { one: "слово", few: "слова", many: "слов", other: "слова" });
const ruMarked = (n: number) => pluralize(n, "ru", { one: "отмечено", few: "отмечены", many: "отмечено", other: "отмечены" });
const en = (n: number) => pluralize(n, "en", { one: "word", other: "words" });

export const studyCopy: Record<SurfaceLang, StudyStrings> = {
  ru: {
    metaTitle: "Карточки — Alina Cher",
    title: "Карточки",
    lead: "Переверните карточку, потом отметьте, знаете ли слово. Те, что ещё учите, вернутся в следующем круге.",
    flipHint: "Нажмите на карточку или пробел, чтобы перевернуть",
    flipLabel: "Перевернуть карточку",
    play: "Послушать",
    sideBack: "Русский",
    learning: "Ещё учу",
    know: "Знаю",
    round: "Круг {round}",
    position: "{n} из {m}",
    saveFailed: "Не удалось сохранить ответ. Карточка всё равно идёт дальше, проверьте соединение.",
    roundDone: "Круг {round} пройден",
    stillLearning: "Ещё учу: {list}",
    startRound: "Начать круг {round}",
    doneTitle: "Вы знаете их все",
    doneLead: (n) => `${n} ${ru(n)} ${ruMarked(n)} как знакомые. «Ещё раз» проходит все слова, ничего не сбрасывая: те, что вы отметите «Ещё учу», вернутся.`,
    studyAgain: "Ещё раз",
    takeTest: "Пройти тест",
    backToQuiz: "К квизу",
    progressLabel: "Прогресс",
  },
  en: {
    metaTitle: "Study — Alina Cher",
    title: "Study",
    lead: "Flip the card, then say whether you know the word. The ones you are still learning come back in the next round.",
    flipHint: "Tap the card or press Space to flip",
    flipLabel: "Flip the card",
    play: "Play",
    sideBack: "Russian",
    learning: "Still learning",
    know: "Know it",
    round: "Round {round}",
    position: "{n} of {m}",
    saveFailed: "Could not save this answer. The card still moves on; check your connection.",
    roundDone: "Round {round} is done",
    stillLearning: "Still learning: {list}",
    startRound: "Start round {round}",
    doneTitle: "You know them all",
    doneLead: (n) => `${n} ${en(n)} marked known. Study again plays every word and resets nothing: the ones you mark Still learning come back.`,
    studyAgain: "Study again",
    takeTest: "Take the Test",
    backToQuiz: "Back to the Quiz",
    progressLabel: "Progress",
  },
};
