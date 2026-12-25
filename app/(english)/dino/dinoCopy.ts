import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { pluralize } from "@/lib/pluralCategory";

/**
 * The secret game's strings (docs/decisions/0278), in the saved EN/RU choice (the /start
 * rule, 0257), with the top bar's switch (0363). The Russian says "ты" (0167). The hesitations the dino jumps are
 * Russian in both languages and live in the engine (lib/dinoGame/engine.ts).
 */
export type DinoCopy = {
  metaTitle: string;
  back: string;
  eyebrow: string;
  title: string;
  lead: string;
  /** The score tiles' labels. */
  phrases: string;
  passed: string;
  best: string;
  /** The game field's accessible name. */
  field: string;
  readyTitle: string;
  readyText: string;
  start: string;
  newBest: string;
  oops: string;
  /** The end card's title, with the right plural. */
  overTitle: (n: number) => string;
  overText: string;
  again: string;
  findCourse: string;
  emptyTitle: string;
  emptyText: string;
  emptyLink: string;
};

export const dinoCopy: Record<SurfaceLang, DinoCopy> = {
  ru: {
    metaTitle: "Секретная игра",
    back: "Назад к курсам",
    eyebrow: "секретная игра",
    title: "Динозавр учится говорить",
    lead: "Перепрыгивай заминки и паузы — «ээ…», «м-м-м…», «…» — и собирай английские фразы. Прыжок — тап, клик или пробел.",
    phrases: "фраз",
    passed: "заминок",
    best: "рекорд",
    field: "Игровое поле. Прыжок: тап, клик, пробел или стрелка вверх",
    readyTitle: "Поможешь ему заговорить?",
    readyText: "Серые «ээ…» и паузы «…» перепрыгивай. Фиолетовые фразы собирай.",
    start: "Начать",
    newBest: "новый рекорд!",
    oops: "ой, заминка",
    overTitle: (n) => `Динозавр сказал ${n} ${pluralize(n, "ru", { one: "фразу", few: "фразы", many: "фраз", other: "фразы" })}!`,
    overText: "А в настоящем разговоре с такими фразами помогают курсы — по 10–15 минут в день.",
    again: "Ещё раз",
    findCourse: "Подобрать курс →",
    emptyTitle: "Фразы для игры скоро появятся",
    emptyText: "Динозавру пока нечего собирать. Загляни позже, а пока посмотри курсы.",
    emptyLink: "Все курсы →",
  },
  en: {
    metaTitle: "Secret game",
    back: "Back to courses",
    eyebrow: "secret game",
    title: "The dino learns to talk",
    lead: "Jump over the hesitations and pauses (“ээ…”, “м-м-м…”, “…”) and collect English phrases. Jump with a tap, a click or the space bar.",
    phrases: "phrases",
    passed: "jumped",
    best: "best",
    field: "Game field. Jump: tap, click, Space or the up arrow",
    readyTitle: "Help the dino talk?",
    readyText: "Jump over the grey “ээ…” and the pauses “…”. Collect the violet phrases.",
    start: "Start",
    newBest: "new best!",
    oops: "oops, a hesitation",
    overTitle: (n) => `The dino said ${n} ${pluralize(n, "en", { one: "phrase", other: "phrases" })}!`,
    overText: "In a real conversation, the courses help with phrases like these, 10–15 minutes a day.",
    again: "Play again",
    findCourse: "Find a course →",
    emptyTitle: "The game’s phrases are on their way",
    emptyText: "The dino has nothing to collect yet. Come back soon, and see the courses meanwhile.",
    emptyLink: "All courses →",
  },
};
