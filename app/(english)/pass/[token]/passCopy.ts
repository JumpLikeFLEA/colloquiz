import type { SignOutLineCopy } from "../../SignOutLine";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";

/**
 * The free-access page's strings (docs/decisions/0307). Both languages: the
 * page follows the saved EN/RU choice, with the top bar's switch, as the join
 * page (docs/decisions/0148, 0363). Imported only by the Server Component
 * page, so it ships to no client bundle.
 *
 * New copy, pending owner/partner review.
 */
type State = { title: string; body: string };
type PassStrings = {
  metaTitle: string;
  eyebrow: string;
  heading: string;
  body: string;
  signedOutBody: string;
  signedOutCta: string;
  /** Followed by the account's email. */
  claimingAs: string;
  claimingSignedIn: string;
  /** "Not you? [Sign out] and sign in…": the button signs out and returns here (SHELL-040). */
  otherAccount: SignOutLineCopy;
  claim: string;
  alreadyHasPass: State;
  claimedByYou: State;
  used: State;
  expired: State;
  revoked: State;
  notFound: State;
  courses: string;
  home: string;
};

export const passCopy: Record<SurfaceLang, PassStrings> = {
  en: {
    metaTitle: "Free access to the courses",
    eyebrow: "Free access",
    heading: "All courses, free for you",
    body: "This link opens every course in the catalogue, including the new ones we add.",
    signedOutBody: "Sign in or create an account first. Use the account you want to study with.",
    signedOutCta: "Sign in or create an account",
    claimingAs: "Access will open for",
    claimingSignedIn: "Access will open for the account you’re signed in to.",
    otherAccount: { before: "Not you?", signOut: "Sign out", after: "and sign in with the right account." },
    claim: "Open all courses",
    alreadyHasPass: {
      title: "You already have free access",
      body: "All courses are open on this account, so this link wasn’t used. It still works for someone else.",
    },
    claimedByYou: { title: "All courses are open for you", body: "This link is already connected to your account." },
    used: {
      title: "This link has already been used",
      body: "Each link works once. If it was meant for you, ask the person who sent it for a new one.",
    },
    expired: { title: "This link has expired", body: "Ask the person who sent it for a new one." },
    revoked: { title: "This link no longer works", body: "If you think this is a mistake, ask the person who sent it." },
    notFound: {
      title: "This link isn’t valid",
      body: "Check that you opened the whole link, or ask the person who sent it for a new one.",
    },
    courses: "Go to the courses",
    home: "Go to the home page",
  },
  ru: {
    metaTitle: "Бесплатный доступ к курсам",
    eyebrow: "Бесплатный доступ",
    heading: "Все курсы бесплатно для вас",
    body: "Эта ссылка открывает все курсы каталога, в том числе новые, которые мы добавим.",
    signedOutBody: "Сначала войдите или создайте аккаунт. Используйте тот, с которым будете учиться.",
    signedOutCta: "Войти или создать аккаунт",
    claimingAs: "Доступ откроется для",
    claimingSignedIn: "Доступ откроется для аккаунта, в который вы вошли.",
    otherAccount: { before: "Это не вы?", signOut: "Выйдите", after: "и войдите в нужный аккаунт." },
    claim: "Открыть все курсы",
    alreadyHasPass: {
      title: "У вас уже есть бесплатный доступ",
      body: "В этом аккаунте открыты все курсы, поэтому ссылка не использована. Она сработает для другого человека.",
    },
    claimedByYou: { title: "Все курсы для вас открыты", body: "Эта ссылка уже связана с вашим аккаунтом." },
    used: {
      title: "Эту ссылку уже использовали",
      body: "Каждая ссылка работает один раз. Если она была для вас, попросите новую у того, кто её прислал.",
    },
    expired: { title: "Срок действия ссылки истёк", body: "Попросите новую у того, кто её прислал." },
    revoked: { title: "Эта ссылка больше не работает", body: "Если это ошибка, напишите тому, кто её прислал." },
    notFound: {
      title: "Эта ссылка не работает",
      body: "Проверьте, что открыли ссылку целиком, или попросите новую у того, кто её прислал.",
    },
    courses: "Перейти к курсам",
    home: "На главную",
  },
};
