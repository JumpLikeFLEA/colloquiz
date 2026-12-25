/**
 * Learner-facing chrome strings for the English (Floyd) surface. The lesson
 * page's sections here (player buttons, lesson band, completion card, signup
 * offer, paid-lesson notice) are the ENGLISH half of the lesson chrome, which
 * follows the saved EN/RU choice since docs/decisions/0364 (reversing 0080
 * Decision 5). Their Russian twins are in ./copyRu.ts, which no client module
 * imports: the page passes the Russian to the browser in its server render
 * (app/components/lesson-player/LessonCopyContext.tsx), so English stays the
 * client default and the free lesson's JS carries one language. The 404 and the
 * page metadata stay Russian (docs/handoff.md, "Audience and language"). Not an
 * i18n layer: no library, no locale negotiation. The landing page
 * (app/(english)/landingCopy.ts) and the course page
 * (courses/[courseSlug]/courseCopy.ts) keep their strings beside the page.
 *
 * Colloquiz's own chrome (0018 Decision 5) is untouched and stays English —
 * nothing here is imported outside app/(english)/.
 *
 * Bundle note (docs/decisions/0079, "Budget"): any Client Component that
 * imports this module ships the WHOLE object (~2.2 KB gzip) to the browser.
 * On the lesson page that's unavoidable (the player is client-side). Keep it
 * out of client components that render on `/` or the course page. That is
 * why the error boundary's four strings live in
 * ./errorCopy.ts.
 */

// The brand tagline lives in ./tagline.ts so a client component can import it
// without shipping this whole object (docs/decisions/0222 Decision 4).
export { TAGLINE } from "./tagline";

export const alliengllCopy = {
  // The English surface's external name (owner, 2026-12-22, docs/decisions/
  // 0351, superseding 0161's "Alina Cher"): the `%s · Floyd` title
  // template, og:site_name and the share cards' alt text. Colloquiz (/app)
  // keeps lib/site.ts's SITE_NAME.
  siteName: "Floyd",

  // docs/decisions/0079 D9: the course and lesson pages' header wordmark,
  // the same literal display text as the landing header's (0078). Equal to
  // siteName since 0137; kept separate because one is a page element and
  // the other is metadata.
  wordmark: "Floyd",

  // No `landing` block (SHELL-032, docs/decisions/0168): the share cards and
  // the meta description read the landing's own headline and subtitle from
  // app/(english)/landingCopy.ts (`landingShareText`), so there is one place to
  // change them.

  // catalogue.title / .empty moved to app/(english)/landingCopy.ts
  // (2026-09-28 landing exception — those strings are now bilingual and
  // live only on the landing page, the catalogue's only home today).
  catalogue: {
    freeSampleBadge: "Бесплатно",
  },

  // ── Lesson page, English (the Russian is ./copyRu.ts, docs/decisions/0364) ──
  // Pending owner/partner review. Where SHELL-011 (a02dc32) had replaced an
  // earlier English label with Russian, the earlier wording is reused. The
  // course page's strings live in app/(english)/courses/[courseSlug]/
  // courseCopy.ts. `{name}` is a placeholder (lib/alliengll/fillTemplate.ts):
  // the page sends the Russian as JSON, which carries no function.

  player: {
    submit: "Check",
    next: "Next",
    retry: "Try again",
    backToCourse: "Back to course",
    // docs/decisions/0079 D6: the pill above every exercise, "Exercise 3 of 8".
    exercise: "Exercise {n} of {m}",
    // The lesson band's size line ("12 min · 8 exercises") and the
    // completion card's countdown ("3 exercises left").
    exercises: { one: "exercise", other: "exercises" },
    // PLAY-027: the completion card's "N audio clips left" (0310).
    clips: { one: "audio clip", other: "audio clips" },
    minutes: "min",
    // docs/decisions/0079 D5: the lesson band's "Lesson 2 of 8" and the
    // sticky progress strip's accessible name.
    lesson: "Lesson {n} of {m}",
    progressLabel: "Lesson progress",
    why: "Why?",
    hide: "Hide",
    true: "True",
    false: "False",
    dragReorderHint: "Hold and drag the handle to reorder.",
    tapToMatch: "Tap to match",
    returnToPool: "Return to pool",
    allStatementsSorted: "All statements sorted",
    correctAnswerPrefix: "Correct",
    // PLAY-015: an ordering row that is in the wrong place says where it belongs.
    correctPositionPrefix: "Correct position",
    gapLabel: "Gap",
    // Drag gaps: returns every placed word to the bank (one tap on a placed
    // word returns just that one).
    clearAll: "Clear all",
    allWordsPlaced: "All words placed",
    // docs/decisions/0088: the note above a lesson a signed-in learner has
    // already attempted, so a fresh page doesn't read as lost progress.
    previousBestLabel: "Your best",
    previousBestNote: "Answer again to try to beat it. Your best score is kept.",
    previousBestRestoredNote: "Your last answers are below. Retake the lesson to try to beat it: your best score is kept.",
    retakeLesson: "Retake lesson",
    // PLAY-019 (docs/decisions/0210): beside the pill of an exercise answered
    // on an earlier visit. Its inputs stay empty; answering again is optional.
    answeredBefore: "Answered before",
    // docs/decisions/0264: a collapsible chapter's summary row. "answered",
    // not "correct", as in the exercise pill (0079 D6).
    // PLAY-027 (docs/decisions/0310 Decision 6): a chapter's count is its
    // steps, exercises and clips, so "done" rather than "answered".
    chapterAnswered: "done",
    chapterAllAnswered: "all done",
    // PLAY-027 (0310 Decision 8): under a clip once it counts as listened.
    listened: "Listened",
    chapterToggle: "Show or hide this chapter",
    // The strip's contents door (docs/decisions/0265) and the matching slot's two buttons, which
    // were literals in ContentsLoader and MatchingRenderer until 0364.
    contentsDoor: "Contents",
    clearAnswer: "Clear this answer",
    emptySlot: "Empty answer slot — tap to select",
    // The voice task's strings live in lib/alliengll/voiceCopy.ts, loaded
    // only with a voice block (VOICE-005, docs/decisions/0111).
  },

  theory: {
    exampleLabel: "Example",
    selfCheckPlaceholder: "Your answer",
    selfCheckModelAnswerLabel: "Model answer",
    selfCheckShowModelAnswer: "Show model answer",
    /** A table the author hid until opened (docs/decisions/0220). */
    tableShow: "Show the text",
    tableHide: "Hide the text",
    /** Adjacent images shown as one carousel (docs/decisions/0260). */
    carouselLabel: "Images",
    carouselPrevious: "Previous image",
    carouselNext: "Next image",
    videoTitle: "Lesson video",
    videoPlayAriaLabel: "Play video",
    videoClickToPlay: "Click to play video",
  },

  completion: {
    title: "Lesson complete",
    scoreLabel: "Your score",
    nextLesson: "Next lesson",
    reviewTitle: "Answer review",
    reviewExercise: "Exercise",
    // docs/decisions/0079 D7: "17 of 20" under the score, and the card shown
    // until every exercise is answered ("3 exercises left").
    scoreOf: "of",
    remaining: "{items} left",
    remainingBody: "Answer every exercise and your score will appear here.",
    // PLAY-027 (docs/decisions/0310): "2 exercises and 1 audio clip left",
    // and the body while a clip is still to be heard.
    remainingAnd: "and",
    remainingClipsBody: "Answer every exercise and listen to every clip to finish the lesson.",
    // PROG-008 (docs/decisions/0209): the course-complete card. Two numbers,
    // never blended; the share text carries no score (0209 Decision 5).
    courseComplete: "Course complete",
    courseLessons: "Lessons completed",
    courseAverage: "Average score",
    thisLesson: "This lesson",
    nextCourse: "Next course",
    share: "Share",
    shareCopied: "Link copied",
    shareText: "I finished this course on Floyd",
  },

  signupOffer: {
    title: "Save your progress",
    body: "Sign up so your results aren’t lost.",
    cta: "Sign up",
    signIn: "Already have an account? Sign in",
    dismiss: "Not now",
    emailLabel: "Email",
    passwordLabel: "Password",
    submit: "Create account",
    submitting: "Creating account…",
    orDivider: "or",
    oauthGoogle: "Google",
    oauthTelegram: "Continue with Telegram",
    // ANON-012: Telegram is hidden here too until a device pass proves it
    // (docs/decisions/0098 Decision 1), so this names all three.
    inAppBrowserNotice:
      "Telegram and Google sign-in aren’t offered in the Instagram or Telegram in-app browser. Sign up with email, or open this page in your regular browser.",
    // The Colloquiz sign-up form's existing consent wording
    // (app/(colloquiz)/(auth)/AuthScreen.tsx), not new legal copy. `{terms}`
    // and `{privacy}` are the two links.
    consent: "I am 13 or over and agree to the {terms} and {privacy}",
    termsLink: "Terms of Service",
    privacyLink: "Privacy Policy",
    consentRequired: "Confirm that you are 13 or over and agree to the terms.",
    checkEmailTitle: "Check your email",
    checkEmailBody: "We sent you a confirmation link. Open it to finish signing up.",
    genericError: "Something went wrong. Please try again.",
  },

  // ── Russian, fixed ────────────────────────────────────────────────────
  notFound: {
    title: "Страница не найдена",
    body: "Такой страницы не существует или она была перемещена.",
    backHome: "На главную",
  },

  // PLAY-006: a lesson whose metadata is visible (per docs/handoff.md,
  // "preview, precisely") but whose content the caller isn't entitled to —
  // paid, not bought. Plain state only; the real preview screen is M3.
  // The lesson page's English; its Russian is in ./copyRu.ts (0364).
  notAvailable: {
    body: "This lesson opens when you buy the course.",
  },

  // PLAY-006's error boundary strings moved to lib/alliengll/errorCopy.ts
  // (docs/decisions/0079, "Budget"): the boundary is a Client Component that
  // ships with every page, and importing this object there put all of it in
  // the client JS of `/`.
} as const;
