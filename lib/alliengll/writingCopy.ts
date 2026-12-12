/**
 * The writing task's strings (WRITE-001, WRITE-002, docs/decisions/0225).
 * English, like the rest of the lesson chrome (docs/decisions/0080
 * Decision 5). Kept out of lib/alliengll/copy.ts for the voice task's reason:
 * this module ships only in the writing card's own chunk, which a lesson
 * without a writing task never downloads.
 */
export const writingCopy = {
  label: "Writing task",
  answerLabel: "Your answer",
  placeholder: "Write your answer here…",
  practiceNote: "Practice: your answer stays on this device.",
  counter: (n: number, max: number) => `${n} / ${max}`,
  // WRITE-002: sending.
  sendNoteCohort: "Your answer goes to the authors of this course. You can edit it and send again until you get feedback.",
  sendNoteLinked: "Your answer goes to your teacher. You can edit it and send again until you get feedback.",
  send: "Send",
  sending: "Sending…",
  sendAgain: "Send again",
  retry: "Try again",
  sentWaiting: "Sent. Waiting for feedback.",
  unsent: "You have changes that are not sent yet.",
  sendError: "Couldn't send your answer. Check your connection and try again.",
  refused: "Sending isn't available for this task right now. Your answer stays on this device.",
  feedbackHeading: "Feedback",
  locked: "You got feedback, so this answer can't be changed.",
  // WRITE-010 (docs/decisions/0313): the AI check.
  check: {
    button: "Check with AI",
    note: "One AI check per task. It reads your text as it is now.",
    checking: "Reading your text…",
    stalled: "This is taking longer than usual. Come back to this page in a few minutes: the feedback will be here.",
    failed: "We couldn't check your text. It doesn't count towards your limit.",
    unreadable: "We couldn't show this feedback.",
    retry: "Try again",
    error: "Couldn't start the check. Check your connection and try again.",
    dailyCap: (time: string | null) =>
      time ? `You've used today's AI checks. You can check again after ${time}.` : "You've used today's AI checks. Try again tomorrow.",
    off: "AI feedback is off right now. Your text stays on this device.",
    signInBody: "Sign in to check your text and get AI feedback on it.",
    signInCta: "Sign in to check",
    signInNote: "You'll come back to this task. Your text stays on this device.",
  },
} as const;

/**
 * The finished check's own strings (WRITE-010; check-v2, docs/decisions/0313 Decision 17). At A2
 * the model writes its feedback in Russian, and the box it sits in follows it (owner, 2026-12-12):
 * the label, the headings and the disclaimer are Russian for a result stored with level A2, an
 * exception to the English lesson chrome of 0080 Decision 5 inside that one box. The button and
 * the states before a result stay English: the level is not known until the check is done.
 */
export type CheckResultCopy = {
  label: string;
  disclaimer: string;
  headlines: { onTask: string; partly: string };
  offTaskHeading: string;
  mainErrorHeading: string;
  youWrote: string;
  better: string;
  to: string;
  seeMore: (n: number) => string;
  allErrors: (n: number) => string;
  yourText: string;
  legend: string;
  keyError: string;
  keyStrength: string;
  strengthsHeading: string;
  improvedHeading: string;
  upgradesHeading: string;
  phrasesHeading: string;
  goalHeading: string;
};

const RESULT_EN: CheckResultCopy = {
  label: "AI feedback",
  disclaimer: "This feedback is made by AI from your text. It can make mistakes. It is not a grade.",
  headlines: { onTask: "Nice work!", partly: "Good start! Now finish the task" },
  offTaskHeading: "This text doesn't answer the task",
  mainErrorHeading: "One thing to fix",
  youWrote: "You wrote",
  better: "Better",
  to: "to",
  seeMore: (n) => `See ${n} more to fix`,
  allErrors: (n) => `All errors (${n})`,
  yourText: "Your text",
  legend: "What the colours mean",
  keyError: "to fix",
  keyStrength: "good",
  strengthsHeading: "What worked",
  improvedHeading: "Your text, corrected",
  upgradesHeading: "To sound more natural",
  phrasesHeading: "Lesson phrases you used",
  goalHeading: "Your goal for next time",
};

const RESULT_RU: CheckResultCopy = {
  label: "Отзыв ИИ",
  disclaimer: "Этот отзыв написал ИИ по твоему тексту. Он может ошибаться. Это не оценка.",
  headlines: { onTask: "Отличная работа!", partly: "Хорошее начало! Теперь доделай задание" },
  offTaskHeading: "Этот текст не отвечает на задание",
  mainErrorHeading: "Что исправить",
  youWrote: "У тебя",
  better: "Лучше",
  to: "на",
  seeMore: (n) => `Ещё исправления: ${n}`,
  allErrors: (n) => `Все ошибки (${n})`,
  yourText: "Твой текст",
  legend: "Что значат цвета",
  keyError: "исправить",
  keyStrength: "хорошо",
  strengthsHeading: "Что получилось",
  improvedHeading: "Твой текст с исправлениями",
  upgradesHeading: "Чтобы звучать естественнее",
  phrasesHeading: "Фразы из урока в твоём тексте",
  goalHeading: "Цель на следующий текст",
};

/** Russian for a result checked at A2, English otherwise. */
export function checkResultCopy(level: string | null): CheckResultCopy {
  return level === "A2" ? RESULT_RU : RESULT_EN;
}
