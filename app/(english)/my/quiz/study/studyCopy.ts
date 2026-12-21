import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { pluralize } from "@/lib/pluralCategory";

/**
 * Study's strings (VOC-008, docs/decisions/0342). The learner chrome follows the saved EN/RU choice
 * with no toggle of its own, like /my. Imported by the Server Component only: the player gets the
 * resolved strings as props, so no copy module reaches the client bundle (0079, "Budget").
 * Templates use `{round}`, `{n}` and `{m}`.
 */
export type StudyStrings = {
  metaTitle: string;
  title: string;
  lead: string;
  flipHint: string;
  sideFront: string;
  sideBack: string;
  learning: string;
  know: string;
  round: string;
  position: string;
  keys: string;
  saveFailed: string;
  studyAgain: string;
  takeTest: string;
  backToQuiz: string;
  doneLead: string;
  doneTitle: (known: number) => string;
  progressLabel: string;
};

const ru = (n: number) => pluralize(n, "ru", { one: "слово", few: "слова", many: "слов", other: "слова" });
const en = (n: number) => pluralize(n, "en", { one: "word", other: "words" });

export const studyCopy: Record<SurfaceLang, StudyStrings> = {
  ru: {
    metaTitle: "Карточки — Alina Cher",
    title: "Карточки",
    lead: "Переверните карточку, потом отметьте, знаете ли слово. Те, что ещё учите, вернутся в следующем круге.",
    flipHint: "Нажмите на карточку или пробел, чтобы перевернуть",
    sideFront: "Английский",
    sideBack: "Русский",
    learning: "Ещё учу",
    know: "Знаю",
    round: "Круг {round}",
    position: "{n} из {m}",
    keys: "Пробел: перевернуть · 1: ещё учу · 2: знаю",
    saveFailed: "Не удалось сохранить ответ. Карточка всё равно идёт дальше, проверьте соединение.",
    studyAgain: "Ещё раз",
    takeTest: "Пройти тест",
    backToQuiz: "К квизу",
    doneLead: "«Ещё раз» проходит все слова, ничего не сбрасывая: слова, которые вы отметите «Ещё учу», вернутся.",
    doneTitle: (n) => `Выучено: ${n} ${ru(n)}`,
    progressLabel: "Прогресс",
  },
  en: {
    metaTitle: "Study — Alina Cher",
    title: "Study",
    lead: "Flip the card, then say whether you know the word. The ones you are still learning come back in the next round.",
    flipHint: "Tap the card or press Space to flip",
    sideFront: "English",
    sideBack: "Russian",
    learning: "Still learning",
    know: "Know it",
    round: "Round {round}",
    position: "{n} of {m}",
    keys: "Space: flip · 1: still learning · 2: know it",
    saveFailed: "Could not save this answer. The card still moves on; check your connection.",
    studyAgain: "Study again",
    takeTest: "Take the Test",
    backToQuiz: "Back to the Quiz",
    doneLead: "Study again plays every word and resets nothing: the ones you mark Still learning come back.",
    doneTitle: (n) => `${n} ${en(n)} known`,
    progressLabel: "Progress",
  },
};
