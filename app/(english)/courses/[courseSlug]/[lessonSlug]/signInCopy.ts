import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";

/**
 * ANON-011 — the sign-in screen's strings (docs/decisions/0104), in both
 * languages: the lesson page shows the saved choice (docs/decisions/0364).
 *
 * Its own module, not `lib/alliengll/copy.ts`: copy.ts is imported by the
 * client `LessonPlayer`, so every string added there ships to every open
 * lesson. This file is imported only by the Server Components
 * `LessonUnavailable` and `TeaserBlock`, so it ships to no client bundle (the
 * accountCopy.ts / errorCopy.ts precedent, docs/decisions/0079 "Budget"), and
 * both languages can live here.
 *
 * Pending owner/partner review.
 */
export const signInCopy: Record<SurfaceLang, { title: string; body: string; cta: string; openLessonLead: string; watchVideo: string }> = {
  en: {
    title: "Sign in to open this lesson",
    body: "It’s free. All you need is an account.",
    cta: "Sign in or create an account",
    /** Followed by the open lesson's title, as a link. */
    openLessonLead: "Or start with an open lesson:",
    /** A teaser video's facade: a link out, not an in-place embed (0104). */
    watchVideo: "Watch on YouTube",
  },
  ru: {
    title: "Войдите, чтобы открыть этот урок",
    body: "Это бесплатно. Нужен только аккаунт.",
    cta: "Войти или создать аккаунт",
    openLessonLead: "Или начните с открытого урока:",
    watchVideo: "Смотреть на YouTube",
  },
};

/**
 * COH-004 — a cohort lesson whose week hasn't opened yet
 * (docs/decisions/0108). `{date}` is the unlock moment in the viewer's local
 * time (LocalDateTime). Pending owner/partner review.
 */
export const scheduledCopy: Record<SurfaceLang, { title: string; opensOn: string }> = {
  en: { title: "This lesson isn’t open yet", opensOn: "It opens on {date}." },
  ru: { title: "Этот урок ещё не открыт", opensOn: "Он откроется {date}." },
};

/**
 * PLAY-006 — the notice on a lesson whose content the caller isn't entitled to (paid, not bought),
 * here since docs/decisions/0364 (it was in lib/alliengll/copy.ts, which ships with the player;
 * only this Server Component shows it). Pending owner/partner review.
 */
export const notAvailableCopy: Record<SurfaceLang, { body: string }> = {
  en: { body: "This lesson opens when you buy the course." },
  ru: { body: "Этот урок откроется после покупки курса." },
};

/**
 * PAY-001 — the paid lesson's way in (docs/decisions/0136); PAY-006
 * (docs/decisions/0317) the in-app checkout. Pending owner/partner review.
 */
export const paidCopy: Record<SurfaceLang, { getAccess: string; buyCourse: string }> = {
  en: { getAccess: "How to get access", buyCourse: "Buy the course" },
  ru: { getAccess: "Как получить доступ", buyCourse: "Купить курс" },
};
