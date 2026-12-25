import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import type { NotebookTab } from "@/lib/notebook/tabs";

/**
 * The notebook's strings (PROG-014, docs/decisions/0240). Both languages: like `/my`, the page
 * follows the saved EN/RU choice with no toggle of its own (docs/decisions/0120). Imported only by
 * Server Components; keep it out of Client Components (docs/decisions/0079, "Budget"). The AI
 * disclaimer and the recording kinds are `/my`'s own strings (myCopy), not repeated here.
 *
 * VOC-006 (docs/decisions/0340): two parts, Fixes and Vocabulary. Vocabulary's strings start from
 * the VIS-009 canvas (docs/ui-decisions.md, "Vocabulary and Quiz design picks"), less its promises
 * that are not built yet (the sound, the Quiz).
 *
 * New copy, pending owner/partner review.
 */
type NotebookStrings = {
  metaTitle: string;
  eyebrow: string;
  title: string;
  lead: string;
  summaryTitle: string;
  goal: string;
  nextStep: string;
  noFollow: string;
  recordLabel: string;
  lessonsCompleted: string;
  recordingsSent: string;
  wordsSaved: string;
  coursesLabel: string;
  allCourses: string;
  untitledCourse: string;
  tabsLabel: string;
  tabs: Record<NotebookTab, string>;
  youSaid: string;
  better: string;
  /** PROG-025: the fold that opens a fix's explanation, and its label while open. */
  why: string;
  hideWhy: string;
  emptyTab: Record<NotebookTab, string>;
  /** Vocabulary (VOC-006). */
  vocabEmptyTitle: string;
  vocabEmptyBody: string;
  trPending: string;
  trNone: string;
  notInQuiz: string;
  /** VOC-004: a word that fits the rule and has no clip yet; ▶'s name. */
  noSound: string;
  play: string;
  note: string;
  olderWords: string;
  newestWords: string;
  noOlder: string;
  pagerLabel: string;
  addsHint: string;
  highlightHint: string;
  emptyCourse: string;
  emptyTitle: string;
  emptyBody: string;
  chooseCourse: string;
  recordingsTitle: string;
  recording: string;
  keptUntil: string;
  deletedSoon: string;
  audioDeleted: string;
  audioDeletedNotesKept: string;
  listen: string;
  /** PROG-019 (0243). */
  download: string;
  /** "{format}" is WEBM, OGG or M4A. */
  fileFormat: string;
  unknownFormat: string;
  downloadNotebook: string;
};

export const notebookCopy: Record<SurfaceLang, NotebookStrings> = {
  ru: {
    metaTitle: "Notebook",
    eyebrow: "Ваш аккаунт",
    title: "Notebook",
    lead: "Ваши слова и исправления из ваших записей.",
    summaryTitle: "Последний разбор",
    goal: "Цель",
    nextStep: "Следующий шаг",
    noFollow: "У этой записи нет цели или следующего шага.",
    recordLabel: "Ваши итоги",
    lessonsCompleted: "пройдено уроков",
    recordingsSent: "отправлено записей",
    wordsSaved: "сохранено слов",
    coursesLabel: "Курс",
    allCourses: "Все курсы",
    untitledCourse: "Курс",
    tabsLabel: "Разделы блокнота",
    tabs: { fixes: "Ошибки", vocabulary: "Словарь" },
    youSaid: "Вы сказали",
    better: "Лучше",
    why: "Почему?",
    hideWhy: "Скрыть",
    emptyTab: {
      fixes: "Исправлений пока нет. Они появятся здесь после разбора вашей записи.",
      vocabulary: "Словарь пока пуст.",
    },
    vocabEmptyTitle: "Словарь пока пуст",
    // The lesson's chip is «В словарь» in Russian since docs/decisions/0364.
    vocabEmptyBody: "Выделите слово или короткую фразу в любом уроке и нажмите „В словарь“. Оно появится здесь с переводом.",
    trPending: "Перевод скоро появится",
    trNone: "Перевода пока нет",
    notInQuiz: "Не в квизе: больше 5 слов",
    noSound: "Звука пока нет",
    play: "Послушать",
    note: "Заметка:",
    olderWords: "Более старые слова",
    newestWords: "К новым словам",
    noOlder: "Более старых слов нет.",
    pagerLabel: "Страницы словаря",
    addsHint: "Добавит «{phrase}» в Словарь",
    highlightHint: "Больше 5 слов: выделите нужную часть и нажмите «В словарь».",
    emptyCourse: "В этом курсе здесь пока ничего нет.",
    emptyTitle: "Блокнот пока пуст",
    emptyBody: "Выделяйте слова в уроках, чтобы сохранить их здесь, и запишите голосовое задание: исправления из разбора тоже появятся здесь.",
    chooseCourse: "Выбрать курс",
    recordingsTitle: "Записи",
    recording: "Запись",
    keptUntil: "Хранится до",
    deletedSoon: "Аудио скоро будет удалено",
    audioDeleted: "Аудио удалено",
    audioDeletedNotesKept: "Аудио удалено, заметки сохранены",
    listen: "Послушать в уроке",
    download: "Скачать",
    fileFormat: "файл {format}",
    unknownFormat: "аудиофайл",
    downloadNotebook: "Скачать блокнот (.txt)",
  },
  en: {
    metaTitle: "Notebook",
    eyebrow: "Your account",
    title: "Notebook",
    lead: "Your words, and the fixes from your recordings.",
    summaryTitle: "Latest summary",
    goal: "Goal",
    nextStep: "Next step",
    noFollow: "This recording has no goal or next step.",
    recordLabel: "Your record",
    lessonsCompleted: "lessons completed",
    recordingsSent: "recordings sent",
    wordsSaved: "words saved",
    coursesLabel: "Course",
    allCourses: "All courses",
    untitledCourse: "Course",
    tabsLabel: "Notebook sections",
    tabs: { fixes: "Fixes", vocabulary: "Vocabulary" },
    youSaid: "You said",
    better: "Better",
    why: "Why?",
    hideWhy: "Hide",
    emptyTab: {
      fixes: "No fixes yet. They appear here after feedback on your recording.",
      vocabulary: "Your Vocabulary is empty.",
    },
    vocabEmptyTitle: "Your Vocabulary is empty",
    vocabEmptyBody: "Highlight a word or a short phrase in any lesson and tap Save to Vocabulary. It lands here with a translation.",
    trPending: "Translation on its way",
    trNone: "No translation yet",
    notInQuiz: "Not in the Quiz: over 5 words",
    noSound: "No sound yet",
    play: "Play",
    note: "Note:",
    olderWords: "Older words",
    newestWords: "Newest words",
    noOlder: "No older words.",
    pagerLabel: "Vocabulary pages",
    addsHint: "Adds “{phrase}” to Vocabulary",
    highlightHint: "Over 5 words: highlight the part you want, then tap Save to Vocabulary.",
    emptyCourse: "Nothing here from this course yet.",
    emptyTitle: "Your notebook is empty",
    emptyBody: "Highlight words in a lesson to save them here, and record a voice task: the fixes from its feedback are kept here too.",
    chooseCourse: "Choose a course",
    recordingsTitle: "Recordings",
    recording: "Recording",
    keptUntil: "Kept until",
    deletedSoon: "The audio will be deleted soon",
    audioDeleted: "Audio deleted",
    audioDeletedNotesKept: "Audio deleted, notes kept",
    listen: "Listen in the lesson",
    download: "Download",
    fileFormat: "{format} file",
    unknownFormat: "audio file",
    downloadNotebook: "Download notebook (.txt)",
  },
};
