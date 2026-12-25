import type { SurfaceLang } from "../alliengll/surfaceLang";
import type { PluralForms } from "../pluralCategory";

/**
 * Keep Talking's strings (docs/decisions/0366; the owner's table in
 * docs/design/keep-talking/keep-talking.md). The learner chrome follows the saved EN/RU choice; the
 * questions and the bonus words stay in English, and "Keep Talking" is a name, never translated
 * (0362 Decision 13). Imported by the server page only: the player gets the resolved strings as
 * props (0079, "Budget"), so they are plain data. Templates use `{n}`; the two counts carry their
 * plural forms, chosen on the client by lib/pluralCategory.
 */
export type KeepTalkingStrings = {
  metaTitle: string;
  pill: string;
  intro: string;
  /** The locked page's intro: what the game is, naming no control the locked page lacks (PROG-031). */
  introLocked: string;
  level: string;
  time: string;
  emptyCloud: string;
  startLine: string;
  spin: string;
  spinning: string;
  think: string;
  ready: string;
  another: string;
  startTalking: string;
  finish: string;
  words: string;
  oneTake: string;
  twoTakes: string;
  take: string;
  seconds: PluralForms;
  pauses: PluralForms;
  again: string;
  newQuestion: string;
  play: string;
  pause: string;
  /** Under a take whose `play()` the browser refused (PROG-031). */
  playFailed: string;
  noMic: string;
  silence: string;
  locked: string;
  /** The scene's accessible name. */
  sceneLabel: string;
};

export const keepTalkingCopy: Record<SurfaceLang, KeepTalkingStrings> = {
  en: {
    metaTitle: "Keep Talking — Floyd",
    pill: "Speaking game",
    intro: "Choose your level, spin a question and talk about it. The dino flies while you speak and waits while you think.",
    introLocked: "A speaking game: a random question for your level, up to 90 seconds to answer it out loud, and a dino that flies while you speak.",
    level: "Your level",
    time: "Up to 90 seconds to talk",
    emptyCloud: "Your question will land here",
    startLine: "A random question for your level",
    spin: "Spin a question",
    spinning: "Spinning…",
    think: "Think for a moment: {n}",
    ready: "Ready when you are",
    another: "Another question",
    startTalking: "Start talking",
    finish: "Finish",
    words: "Bonus words",
    oneTake: "That was your voice",
    twoTakes: "Two takes, one question",
    take: "Take {n}",
    seconds: { one: "{n} second", other: "{n} seconds" },
    pauses: { one: "{n} long pause", other: "{n} long pauses" },
    again: "Say it again, better",
    newQuestion: "New question",
    play: "Play take {n}",
    pause: "Pause take {n}",
    playFailed: "Your browser couldn't play this take.",
    noMic: "We can't hear you. Allow the microphone in your browser and try again.",
    silence: "We didn't catch any sound. Check your microphone and try again.",
    locked: "Keep Talking opens with any course.",
    sceneLabel: "Keep Talking",
  },
  ru: {
    metaTitle: "Keep Talking — Floyd",
    pill: "Разговорная игра",
    intro:
      "Выберите уровень, получите случайный вопрос и ответьте на него вслух. Динозавр летит, пока вы говорите, и ждёт, пока вы думаете.",
    introLocked:
      "Разговорная игра: случайный вопрос для вашего уровня, до 90 секунд на ответ вслух и динозавр, который летит, пока вы говорите.",
    level: "Ваш уровень",
    time: "До 90 секунд на ответ",
    emptyCloud: "Здесь появится ваш вопрос",
    startLine: "Случайный вопрос для вашего уровня",
    spin: "Получить вопрос",
    spinning: "Выбираем вопрос…",
    think: "Время подумать: {n}",
    ready: "Начинайте, когда будете готовы",
    another: "Другой вопрос",
    startTalking: "Начать говорить",
    finish: "Закончить",
    words: "Бонусные слова",
    oneTake: "Так звучал ваш голос",
    twoTakes: "Две попытки, один вопрос",
    take: "Попытка {n}",
    seconds: { one: "{n} секунда", few: "{n} секунды", many: "{n} секунд", other: "{n} секунды" },
    pauses: { one: "{n} долгая пауза", few: "{n} долгие паузы", many: "{n} долгих пауз", other: "{n} долгой паузы" },
    again: "Сказать ещё раз, лучше",
    newQuestion: "Новый вопрос",
    play: "Слушать попытку {n}",
    pause: "Остановить попытку {n}",
    playFailed: "Браузер не смог воспроизвести эту попытку.",
    noMic: "Мы вас не слышим. Разрешите доступ к микрофону в браузере и попробуйте ещё раз.",
    silence: "Звука не было. Проверьте микрофон и попробуйте ещё раз.",
    locked: "Keep Talking открывается с покупкой любого курса.",
    sceneLabel: "Keep Talking",
  },
};
