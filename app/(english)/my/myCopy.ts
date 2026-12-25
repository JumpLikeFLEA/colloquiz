import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import type { GreetingKind } from "@/lib/myLearning/greeting";
import { pluralize } from "@/lib/pluralCategory";

/**
 * The learner home's strings (PROG-002, docs/decisions/0120). Both languages:
 * `/my` follows the saved EN/RU choice, and since docs/decisions/0361 every My
 * learning page carries the switch in its header (MyHeader). Imported only by
 * Server Components; keep it out of Client Components (docs/decisions/0079,
 * "Budget"). NotebookTabs, the one client island on /my, is handed its strings.
 *
 * The redesign's strings (docs/decisions/0362) are the owner's spec
 * (docs/design/my-learning/floyd-my-learning.md, section 10). Notebook, Quiz,
 * Study, Test, Match, Dino Doors and Keep Talking are names, never translated.
 */
const wordsRu = (n: number) => pluralize(n, "ru", { one: "слово", few: "слова", many: "слов", other: "слова" });
const wordsEn = (n: number) => pluralize(n, "en", { one: "word", other: "words" });
type MyStrings = {
  metaTitle: string;
  /** The h1 (0362): "Hi" with no course, "Welcome back" with one; the name is left out when unknown. */
  greeting: (kind: GreetingKind, name: string | null) => string;
  /** The header's link to the catalogue (0361) and the My courses link. */
  allCourses: string;
  /** The header's EN/RU switch, named as the catalogue names it. */
  languageLabel: string;
  /** The header's gear link to /my/settings. */
  settings: string;
  nextCallTitle: string;
  join: string;
  /** The main block's button to the catalogue. */
  browseCourses: string;
  /** The landing's own words for the onboarding quiz (0308). */
  startQuiz: string;
  /** The main block, New (0362). */
  newTitle: string;
  newBody: string;
  lessonOf: (n: number, total: number) => string;
  continueLesson: string;
  startCourse: string;
  chooseNext: string;
  /** The Notebook block. */
  notebookBlockText: string;
  openNotebook: string;
  emptyVocabulary: string;
  emptyFixes: string;
  /** The Quiz block: the learner's playable words. */
  quizLine: (n: number) => string;
  openQuiz: string;
  /** Keep Talking, open (its "Start talking" link to the game, 0366) and locked. */
  keepTalkingText: string;
  keepTalkingStart: string;
  keepTalkingOpensWith: string;
  keepTalkingLockedText: string;
  chooseCourse: string;
  /** My courses. */
  myCoursesTitle: string;
  finished: string;
  notStarted: string;
  /** PROG-003: followed by the lesson title (0179). Up next no longer draws the row (0362). */
  continuePrefix: string;
  tierBasic: string;
  tierExtended: string;
  feedbackTitle: string;
  feedbackEmpty: string;
  voiceFeedback: string;
  writingFeedback: string;
  finalComment: string;
  openLesson: string;
  openBeforeAfter: string;
  /** The AI feedback section (PROG-007, docs/decisions/0191). */
  aiLead: string;
  aiFirst: string;
  aiFinal: string;
  aiInterim: string;
  teachersTitle: string;
  teachersLead: string;
  linkedSince: string;
  leave: string;
  leaveConfirm: (teacher: string) => string;
  leaveConfirmYes: string;
  /** The Messages section (TCH-004, docs/decisions/0151). */
  messagesTitle: string;
  messagesOpen: string;
  messagesNew: (n: number) => string;
  messagesNone: string;
  /** The Homework section (TCH-005, docs/decisions/0152). */
  homeworkTitle: string;
  homeworkLead: string;
  /** The calendar section (COH-015, docs/decisions/0159). */
  calendarTitle: string;
  calendarLead: string;
  homeworkFrom: (teacher: string) => string;
  homeworkWholeCourse: string;
  homeworkDue: (date: string) => string;
  homeworkWasDue: (date: string) => string;
  homeworkDone: string;
  homeworkProgress: (done: number, total: number) => string;
  homeworkNeedsSignIn: string;
  homeworkNeedsEntitlement: string;
  homeworkOpensOn: (date: string) => string;
  /** The "Up next" card (PROG-009, docs/decisions/0211). */
  upNextTitle: string;
  upNextReplyFrom: (teacher: string) => string;
  upNextReplies: string;
  upNextHomework: (teacher: string) => string;
  upNextCall: string;
};

export const myCopy: Record<SurfaceLang, MyStrings> = {
  ru: {
    metaTitle: "Моё обучение",
    greeting: (kind, name) =>
      kind === "hi" ? (name ? `Привет, ${name}!` : "Привет!") : name ? `С возвращением, ${name}!` : "С возвращением!",
    allCourses: "Все курсы",
    languageLabel: "Язык",
    settings: "Настройки",
    nextCallTitle: "Следующий созвон",
    join: "Подключиться",
    browseCourses: "Все курсы",
    startQuiz: "Начать бесплатно",
    newTitle: "Первый урок бесплатный",
    newBody: "Запишите голос в начале и в конце урока и услышьте разницу.",
    lessonOf: (n, total) => `Урок ${n} из ${total}`,
    continueLesson: "Продолжить урок",
    startCourse: "Начать курс",
    chooseNext: "Выберите следующий курс",
    notebookBlockText: "Ваши слова, фразы и исправления из записей",
    openNotebook: "Открыть Notebook",
    emptyVocabulary: "Встретите в уроке полезное слово, сохраните его, и оно появится здесь.",
    emptyFixes: "Запишите голос в уроке, и здесь появятся исправления.",
    quizLine: (n) => (n === 1 ? "Потренируйте своё слово" : `Потренируйте свои ${n} ${wordsRu(n)}`),
    openQuiz: "Открыть Quiz",
    keepTalkingText: "Случайный вопрос вашего уровня, и можно говорить. Заходите, когда захочется потренировать речь.",
    keepTalkingStart: "Начать говорить",
    keepTalkingOpensWith: "Открывается с любым курсом",
    keepTalkingLockedText: "Случайный вопрос и ваш голос в любое время. Купите любой курс, и Keep Talking сразу откроется.",
    chooseCourse: "Выбрать курс",
    myCoursesTitle: "Мои курсы",
    finished: "Пройден",
    notStarted: "Не начат",
    continuePrefix: "Продолжить: ",
    tierBasic: "Базовый",
    tierExtended: "Расширенный",
    feedbackTitle: "Отзывы",
    feedbackEmpty: "Отзывов пока нет. Они появятся здесь, когда преподаватель ответит на ваши записи.",
    voiceFeedback: "Отзыв на запись",
    writingFeedback: "Отзыв на письменный ответ",
    finalComment: "Итоговый комментарий",
    openLesson: "Открыть урок",
    openBeforeAfter: "До и после",
    aiLead: "Разбор делается автоматически по расшифровке записи, на английском. Он может ошибаться и не является оценкой.",
    aiFirst: "Запись",
    aiFinal: "Итоговая запись",
    aiInterim: "Запись в конце урока",
    teachersTitle: "Ваши преподаватели",
    teachersLead:
      "Пока вы подключены, преподаватель видит ваши ответы, письменные ответы, результаты и записи из блокнота по своим курсам и заданному вам домашнему заданию, но не ваши собственные заметки. Отключиться можно в любой момент.",
    linkedSince: "Подключены с",
    leave: "Отключиться",
    leaveConfirm: (teacher) => `Отключиться от ${teacher}? Преподаватель перестанет видеть ваши ответы, письменные ответы, результаты и записи из блокнота. Переписка останется у вас обоих, но новые сообщения будут недоступны.`,
    leaveConfirmYes: "Да, отключиться",
    messagesTitle: "Сообщения",
    messagesOpen: "Переписка с преподавателями",
    messagesNew: (n) => `Новых: ${n}`,
    messagesNone: "Нет новых сообщений",
    homeworkTitle: "Домашнее задание",
    homeworkLead: "Задания от ваших преподавателей. Срок — просто ориентир: ничего не закрывается.",
    calendarTitle: "Календарь",
    calendarLead: "Старт курса, открытие недель, звонки, сроки домашних заданий и события от преподавателей.",
    homeworkFrom: (teacher) => `от ${teacher}`,
    homeworkWholeCourse: "весь курс",
    homeworkDue: (date) => `Срок: ${date}`,
    homeworkWasDue: (date) => `Срок был ${date}`,
    homeworkDone: "Готово",
    homeworkProgress: (done, total) => `${done} из ${total} уроков`,
    homeworkNeedsSignIn: "Нужно войти в аккаунт",
    homeworkNeedsEntitlement: "Урок пока недоступен",
    homeworkOpensOn: (date) => `Откроется ${date}`,
    upNextTitle: "Что дальше",
    upNextReplyFrom: (teacher) => `Новый ответ: ${teacher}`,
    upNextReplies: "Новые ответы преподавателей",
    upNextHomework: (teacher) => `Домашнее задание от ${teacher}`,
    upNextCall: "Созвон",
  },
  en: {
    metaTitle: "My learning",
    greeting: (kind, name) =>
      kind === "hi" ? (name ? `Hi, ${name}!` : "Hi!") : name ? `Welcome back, ${name}!` : "Welcome back!",
    allCourses: "All courses",
    languageLabel: "Language",
    settings: "Settings",
    nextCallTitle: "Next call",
    join: "Join",
    browseCourses: "Browse courses",
    startQuiz: "Start for free",
    newTitle: "Your first lesson is free",
    newBody: "Record your voice at the start and at the end, and hear the difference in one lesson.",
    lessonOf: (n, total) => `Lesson ${n} of ${total}`,
    continueLesson: "Continue the lesson",
    startCourse: "Start the course",
    chooseNext: "Choose your next course",
    notebookBlockText: "Your words, phrases and the fixes from your recordings",
    openNotebook: "Open Notebook",
    emptyVocabulary: "See a useful word in a lesson? Save it, and it will be waiting for you here.",
    emptyFixes: "Record your voice in a lesson, and your fixes will appear here.",
    quizLine: (n) => `Practise the ${n} ${wordsEn(n)} you saved`,
    openQuiz: "Open the Quiz",
    keepTalkingText: "Get a random question for your level and talk about it. Come back any time you want to speak.",
    keepTalkingStart: "Start talking",
    keepTalkingOpensWith: "Opens with any course",
    keepTalkingLockedText: "A random question and your voice, any time you like. Get any course to open Keep Talking.",
    chooseCourse: "Choose a course",
    myCoursesTitle: "My courses",
    finished: "Finished",
    notStarted: "Not started",
    continuePrefix: "Continue: ",
    tierBasic: "Basic",
    tierExtended: "Extended",
    feedbackTitle: "Feedback",
    feedbackEmpty: "No feedback yet. It appears here when your teacher answers your recordings.",
    voiceFeedback: "Feedback on your recording",
    writingFeedback: "Feedback on your written answer",
    finalComment: "Final comment",
    openLesson: "Open lesson",
    openBeforeAfter: "Before and after",
    aiLead: "This feedback is made by AI from your recordings. It can make mistakes. It is not a grade.",
    aiFirst: "Recording",
    aiFinal: "Final recording",
    aiInterim: "End-of-lesson recording",
    teachersTitle: "Your teachers",
    teachersLead:
      "While you are linked, a teacher sees your answers, written answers, scores and notebook entries from their courses and the homework they assign you, but never the notes you write yourself. You can leave at any time.",
    linkedSince: "Linked since",
    leave: "Leave",
    leaveConfirm: (teacher) => `Leave ${teacher}? They will no longer see your answers, written answers, scores or notebook entries. Your conversation stays readable to both of you but takes no new messages.`,
    leaveConfirmYes: "Yes, leave",
    messagesTitle: "Messages",
    messagesOpen: "Conversations with your teachers",
    messagesNew: (n) => `${n} new`,
    messagesNone: "No new messages",
    homeworkTitle: "Homework",
    homeworkLead: "Tasks from your teachers. A due date is a guide: nothing locks.",
    calendarTitle: "Calendar",
    calendarLead: "When your course starts, when each week opens, calls, homework due dates and events from your teachers.",
    homeworkFrom: (teacher) => `from ${teacher}`,
    homeworkWholeCourse: "whole course",
    homeworkDue: (date) => `Due ${date}`,
    homeworkWasDue: (date) => `Was due ${date}`,
    homeworkDone: "Done",
    homeworkProgress: (done, total) => `${done} of ${total} lessons`,
    homeworkNeedsSignIn: "Sign in to open",
    homeworkNeedsEntitlement: "Not available yet",
    homeworkOpensOn: (date) => `Opens ${date}`,
    upNextTitle: "Up next",
    upNextReplyFrom: (teacher) => `New reply from ${teacher}`,
    upNextReplies: "New replies from your teachers",
    upNextHomework: (teacher) => `Homework from ${teacher}`,
    upNextCall: "Call",
  },
};
