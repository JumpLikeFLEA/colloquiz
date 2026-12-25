import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";

/**
 * Dino Doors' strings (docs/decisions/0357). The learner chrome follows the saved EN/RU choice with
 * no toggle of its own, like the rest of the Quiz (0341); words and translations stay as the learner
 * saved them. Imported by the Server Component only: the player gets the resolved strings as props
 * (0079, "Budget"). Templates use `{n}`, `{total}`, `{k}`, `{en}`, `{ru}`, `{words}`.
 */
export type DoorsStrings = {
  metaTitle: string;
  title: string;
  lead: string;
  sceneLabel: string;
  ask: string;
  right: string;
  wrong: string;
  progress: string;
  endStatus: string;
  endTitle: string;
  result: string;
  resultAll: string;
  again: string;
  study: string;
  back: string;
};

export const doorsCopy: Record<SurfaceLang, DoorsStrings> = {
  ru: {
    metaTitle: "Dino Doors — Floyd",
    title: "Dino Doors",
    lead: "Прочитайте слово на облаке и нажмите на дверь с его переводом. Не спешите, дино подождёт.",
    sceneLabel: "Игра «Двери Дино»",
    ask: "Какая дверь верная?",
    right: "Да! {en} = {ru}",
    wrong: "Не эта. {en} = {ru}",
    progress: "{n} из {total}",
    endStatus: "Мягкая посадка",
    endTitle: "Все двери открыты!",
    result: "{k} из {total} с первой попытки. Повторите: {words}",
    resultAll: "Все {total} с первой попытки.",
    again: "Ещё полёт",
    study: "Карточки",
    back: "К квизу",
  },
  en: {
    metaTitle: "Dino Doors — Floyd",
    title: "Dino Doors",
    lead: "Read the word on the cloud and tap the door with its translation. No rush, the dino will wait.",
    sceneLabel: "Dino Doors game",
    ask: "Which door is it?",
    right: "Yes! {en} = {ru}",
    wrong: "Not this one. {en} = {ru}",
    progress: "{n} of {total}",
    endStatus: "Landed safely",
    endTitle: "All doors open!",
    result: "{k} of {total} on the first try. Look again at: {words}",
    resultAll: "All {total} on the first try.",
    again: "Fly again",
    study: "Study",
    back: "Back to the Quiz",
  },
};
