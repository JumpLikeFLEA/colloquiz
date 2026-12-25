import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { pluralize } from "@/lib/pluralCategory";
import type { QuizMode } from "@/lib/quiz/modes";

/**
 * The Quiz's strings (VOC-007, docs/decisions/0341; Dino Doors, 0357): the entry on /my and the hub at /my/quiz. The
 * text is the design canvas's approved starting copy (docs/ui-decisions.md, "Vocabulary and Quiz
 * design picks"); the learner chrome follows the saved EN/RU choice, switched in the My learning
 * header (0361). The mode names are never translated (0362). Imported only by Server Components (docs/decisions/0079, "Budget").
 */
const words = {
  en: (n: number) => pluralize(n, "en", { one: "word", other: "words" }),
  ru: (n: number) => pluralize(n, "ru", { one: "слово", few: "слова", many: "слов", other: "слова" }),
};

type ModeStrings = { title: string; body: string };

type QuizStrings = {
  metaTitle: string;
  backToMy: string;
  title: string;
  /** The Quiz block on /my with no playable words (0362; the rest of the block is myCopy's). */
  emptyBody: string;
  // The hub.
  hubLead: (n: number) => string;
  hubLeadCourse: (n: number, course: string) => string;
  coursesLabel: string;
  allCourses: string;
  untitledCourse: string;
  modes: Record<QuizMode, ModeStrings>;
  /** The mode meta line: what is under the filter, or why the mode is off. */
  testMeta: string;
  studyMeta: (n: number) => string;
  matchMeta: string;
  doorsMeta: string;
  needsWords: (need: number, missing: number) => string;
  comingSoon: string;
  start: string;
};

export const quizCopy: Record<SurfaceLang, QuizStrings> = {
  ru: {
    metaTitle: "Quiz — Floyd",
    backToMy: "Моё обучение",
    title: "Quiz",
    emptyBody: "Выделите слово или короткую фразу в любом уроке и нажмите Save. Когда слов станет несколько, здесь откроется квиз.",
    hubLead: (n) => `Все ${n} ${words.ru(n)}, или выберите курс`,
    hubLeadCourse: (n, course) => `${n} ${words.ru(n)} в курсе ${course}`,
    coursesLabel: "Курс",
    allCourses: "Все курсы",
    untitledCourse: "Курс",
    modes: {
      study: { title: "Study", body: "Карточки: отмечайте, знаете ли слово; те, что ещё учите, вернутся." },
      test: { title: "Test", body: "10 разных вопросов: выберите перевод, заполните пропуск в предложении, верно или нет." },
      match: { title: "Match", body: "12 плиток, 6 пар: нажмите слово, затем его перевод." },
      doors: { title: "Dino Doors", body: "Слово на облаке и две двери с переводами: пролетите в верную." },
    },
    testMeta: "Результат не сохраняется",
    studyMeta: (n) => `${n} ${words.ru(n)}`,
    matchMeta: "Без таймера, ничего не сохраняется",
    doorsMeta: "6 слов за полёт, без таймера, ничего не сохраняется",
    needsWords: (need, missing) => `Нужно ${need} ${words.ru(need)}: сохраните ещё ${missing}`,
    comingSoon: "Скоро",
    start: "Начать",
  },
  en: {
    metaTitle: "Quiz — Floyd",
    backToMy: "My learning",
    title: "Quiz",
    emptyBody: "Highlight a word or a short phrase in any lesson and tap Save. Once you have a few, the Quiz opens here.",
    hubLead: (n) => `All ${n} ${words.en(n)}, or pick a course`,
    hubLeadCourse: (n, course) => `${n} ${words.en(n)} in ${course}`,
    coursesLabel: "Course",
    allCourses: "All courses",
    untitledCourse: "Course",
    modes: {
      study: { title: "Study", body: "Flip cards. Say whether you know each word; the ones you are still learning come back." },
      test: { title: "Test", body: "10 mixed questions: pick the translation, fill the gap in a sentence, true or false." },
      match: { title: "Match", body: "12 tiles, 6 pairs: tap a word, then its translation." },
      doors: { title: "Dino Doors", body: "A word on a cloud, two doors with translations: fly through the right one." },
    },
    testMeta: "Score shown, not saved",
    studyMeta: (n) => `${n} ${words.en(n)}`,
    matchMeta: "No clock, nothing saved",
    doorsMeta: "6 words a flight, no timer, nothing saved",
    needsWords: (need, missing) => `Needs ${need} ${words.en(need)}: save ${missing} more`,
    comingSoon: "Coming soon",
    start: "Start",
  },
};
