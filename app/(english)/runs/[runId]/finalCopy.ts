import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";

/**
 * The before/after screen's strings (COH-005, docs/decisions/0115), in the
 * saved choice since docs/decisions/0364, with the switch in the page's bar.
 * Read only by the page, a Server Component, so both languages live here and
 * none reaches a client bundle. Pending partner review.
 */
export type FinalCopy = {
  eyebrow: string;
  backToCourse: string;
  intro: string;
  before: string;
  after: string;
  /** A slot's lesson is open and nothing was sent for it. */
  missing: string;
  /** `{lesson}` is the lesson's title, a link when it can be opened. */
  recordIn: string;
  /** No readable lesson holds the slot: a later week not open yet, or none authored. */
  unknown: { before: string; after: string };
  /** The 6-month purge (060) removed the take. Never "missing". */
  removed: string;
  comment: { heading: string; pending: string };
  /** The final take's AI feedback (PROG-007, docs/decisions/0191). The states reuse voiceAnalysisCopy. */
  analysis: { heading: string; working: string; openLesson: string };
  signedOut: { title: string; body: string; cta: string };
};

/** The tab title stays English, one export for every reader (the 0363 `inviteMeta` precedent). */
export const finalMeta = { title: "Your before and after" };

export const finalCopy: Record<SurfaceLang, FinalCopy> = {
  en: {
    eyebrow: "Before and after",
    backToCourse: "Back to course",
    intro: "The same task, recorded at the start of the course and at the end.",
    before: "Before",
    after: "After",
    missing: "You haven't sent a recording for this task yet.",
    recordIn: "Record it in {lesson}.",
    unknown: {
      before: "This task isn't open yet.",
      after: "This task opens near the end of the course.",
    },
    removed: "This recording was removed after the course ended. You did record it.",
    comment: {
      heading: "Final comment",
      pending: "Your teacher's final comment isn't ready yet. It appears here once it's published.",
    },
    analysis: {
      heading: "AI feedback on your After recording",
      working: "Your AI feedback is still being prepared. Reload this page in a minute.",
      openLesson: "Open the lesson",
    },
    signedOut: {
      title: "Sign in to see your before and after",
      body: "This page shows your own recordings, so you need to be signed in.",
      cta: "Sign in",
    },
  },
  ru: {
    eyebrow: "До и после",
    backToCourse: "К курсу",
    intro: "Одно и то же задание, записанное в начале курса и в конце.",
    before: "До",
    after: "После",
    missing: "Вы ещё не отправили запись для этого задания.",
    recordIn: "Запишите её в уроке {lesson}.",
    unknown: {
      before: "Это задание ещё не открыто.",
      after: "Это задание откроется ближе к концу курса.",
    },
    removed: "Эта запись удалена после окончания курса. Вы её записывали.",
    comment: {
      heading: "Итоговый комментарий",
      pending: "Итоговый комментарий преподавателя ещё не готов. Он появится здесь, когда его опубликуют.",
    },
    analysis: {
      heading: "ИИ-разбор записи «После»",
      working: "ИИ-разбор ещё готовится. Перезагрузите страницу через минуту.",
      openLesson: "Открыть урок",
    },
    signedOut: {
      title: "Войдите, чтобы увидеть свои записи до и после",
      body: "На этой странице ваши собственные записи, поэтому нужно войти.",
      cta: "Войти",
    },
  },
};
