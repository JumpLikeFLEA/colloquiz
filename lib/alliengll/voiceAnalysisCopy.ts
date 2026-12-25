/**
 * The AI voice feedback view's strings (VOICE-014, docs/decisions/0189), in English; the Russian
 * is ./voiceAnalysisCopyRu.ts, sent by the server when the saved choice is Russian
 * (docs/decisions/0364). The analysis itself stays in the language the model writes (0156
 * Decision 5). Kept beside voiceCopy.ts and for the same reason: this module ships only
 * in the feedback view's own chunk, and a lesson without a voice task, or with the analysis
 * switched off, never downloads it.
 */
export const voiceAnalysisCopy = {
  label: "AI feedback",
  disclaimer: "This feedback is made by AI from your recording. It can make mistakes. It is not a grade.",

  // In progress
  pending: "Getting your recording ready…",
  transcribing: "Listening to your recording…",
  analysing: "Reading what you said…",
  stalled: "This is taking longer than usual. Come back to this page in a few minutes: the feedback will be here.",
  loadFailed: "Couldn't check for your feedback. Trying again…",

  // States with no feedback to show
  failedTitle: "We couldn't make feedback for this recording",
  failedBody: "It doesn't count towards your limit. Record again and send it to try once more.",
  withdrawnTitle: "Feedback withdrawn — send again",
  withdrawnBody: "The author took this feedback down because it may have been wrong. Record again and send it to get new feedback.",
  pausedTitle: "AI feedback is paused",
  pausedBody: "Your recording is saved, but it has no AI feedback. Record again and send it when feedback is back.",
  limit: "AI limit reached; your teacher will still answer.",

  limitSelf: "This recording has no AI feedback: you've reached the limit for this task.",

  // Result
  /** VOICE-023 (docs/decisions/0302): chosen by headlineKey, with the stored summary under it. */
  headlines: {
    goodStart: "Good start!",
    niceWork: "Nice work!",
    finishTask: "Good start! Now finish the task",
    bigStep: "Big step up!",
    gettingThere: "You're getting there!",
    progress: "Your progress so far",
    finalRecording: "Your final recording",
  },
  /** first-v3's off-task card (docs/decisions/0262 Decision 1). */
  offTaskHeading: "This recording doesn't answer the task",
  whatWeHeard: "What we heard",
  yourWords: "What you said",
  tapHint: "Tap a marked phrase to see why.",
  legend: "Key",
  expressionsHeading: "Lesson phrases",
  expressionExact: "used",
  expressionClose: "almost",
  notUsedYet: "not used yet",
  tryDashed: "Try one of the dashed phrases next time.",
  mainErrorHeading: "One thing to fix",
  youSaid: "You said",
  better: "Better",
  allErrors: "All errors ({n})",
  seeMore: "See {n} more to fix",
  howItSounds: "How it sounds",
  goalHeading: "Your goal for next time",
  goalReachedHeading: "Your goal from the first recording",
  thenNowHeading: "Then and now",
  then: "Then",
  now: "Now",
  nextStepHeading: "Next step",
  day1: "Day 1 feedback",
  inThisCourse: "In this course",
  lessonWord: "Lesson",
  was: "was",
  truncated: "This feedback covers the first 3 minutes of your recording.",
} as const;
