import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";

/**
 * The learner home's strings (PROG-002, docs/decisions/0120). Both languages:
 * `/my` follows the saved EN/RU choice (owner, 2026-10-11), with no toggle of
 * its own. Imported only by Server Components; keep it out of Client
 * Components (docs/decisions/0079, "Budget").
 *
 * New copy, pending owner/partner review.
 */
type MyStrings = {
  metaTitle: string;
  eyebrow: string;
  title: string;
  lead: string;
  backToCatalogue: string;
  nextCallTitle: string;
  join: string;
  coursesTitle: string;
  coursesEmpty: string;
  browseCourses: string;
  /** The landing's own words for the onboarding quiz (0308). */
  startQuiz: string;
  /** PROG-003: followed by the lesson title (0179). */
  continuePrefix: string;
  attempted: string;
  of: string;
  average: string;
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
  /** PROG-015: the notebook link under the header. */
  notebookTitle: string;
  notebookLead: string;
  /** SHELL-039 (0251): the editor-only Studio row after the notebook. "Studio" is its name in both languages. */
  studioTitle: string;
  studioLead: string;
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
    metaTitle: "Кабинет",
    eyebrow: "Ваш аккаунт",
    title: "Кабинет",
    lead: "Ваши курсы, прогресс и отзывы преподавателя в одном месте.",
    backToCatalogue: "Все курсы",
    nextCallTitle: "Следующий созвон",
    join: "Подключиться",
    coursesTitle: "Курсы",
    coursesEmpty: "Вы ещё не начали ни одного курса.",
    browseCourses: "Выбрать курс",
    startQuiz: "Начать бесплатно",
    continuePrefix: "Продолжить: ",
    attempted: "пройдено уроков",
    of: "из",
    average: "средний результат",
    tierBasic: "Базовый",
    tierExtended: "Расширенный",
    feedbackTitle: "Отзывы",
    feedbackEmpty: "Отзывов пока нет. Они появятся здесь, когда преподаватель ответит на ваши записи.",
    voiceFeedback: "Отзыв на запись",
    writingFeedback: "Отзыв на письменный ответ",
    finalComment: "Итоговый комментарий",
    openLesson: "Открыть урок",
    openBeforeAfter: "До и после",
    notebookTitle: "Блокнот",
    notebookLead: "Фразы, которые вы сказали, исправления и ваши заметки.",
    studioTitle: "Studio",
    studioLead: "Редактируйте свои курсы и отвечайте ученикам.",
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
    eyebrow: "Your account",
    title: "My learning",
    lead: "Your courses, your progress and your teacher's feedback in one place.",
    backToCatalogue: "All courses",
    nextCallTitle: "Next call",
    join: "Join",
    coursesTitle: "Courses",
    coursesEmpty: "You haven't started a course yet.",
    browseCourses: "Browse courses",
    startQuiz: "Start for free",
    continuePrefix: "Continue: ",
    attempted: "lessons completed",
    of: "of",
    average: "average score",
    tierBasic: "Basic",
    tierExtended: "Extended",
    feedbackTitle: "Feedback",
    feedbackEmpty: "No feedback yet. It appears here when your teacher answers your recordings.",
    voiceFeedback: "Feedback on your recording",
    writingFeedback: "Feedback on your written answer",
    finalComment: "Final comment",
    openLesson: "Open lesson",
    openBeforeAfter: "Before and after",
    notebookTitle: "Notebook",
    notebookLead: "The phrases you said, your fixes and your own notes.",
    studioTitle: "Studio",
    studioLead: "Edit your courses and answer your students.",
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
