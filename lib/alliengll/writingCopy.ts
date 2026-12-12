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
    // The result
    label: "AI feedback",
    disclaimer: "This feedback is made by AI from your text. It can make mistakes. It is not a grade.",
    headlines: { onTask: "Nice work!", partly: "Good start! Now finish the task" },
    offTaskHeading: "This text doesn't answer the task",
    mainErrorHeading: "One thing to fix",
    youWrote: "You wrote",
    better: "Better",
    seeMore: (n: number) => `See ${n} more to fix`,
    allErrors: (n: number) => `All errors (${n})`,
    yourText: "Your text",
    legend: "What the colours mean",
    keyError: "to fix",
    keyStrength: "good",
    strengthsHeading: "What worked",
    improvedHeading: "Your text, corrected",
    phrasesHeading: "Lesson phrases you used",
    goalHeading: "Your goal for next time",
  },
} as const;
