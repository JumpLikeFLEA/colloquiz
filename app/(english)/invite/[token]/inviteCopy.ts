import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import type { SignOutLineCopy } from "../../SignOutLine";

/**
 * COH-003 — the claim page's strings (docs/decisions/0107). English only until
 * docs/decisions/0363, which gave the page the EN/RU switch: the page strings
 * follow the saved choice, the share preview does not.
 *
 * `inviteMeta` (the tab title, the link preview's title and description, the
 * share card's eyebrow) stays one English export: a link preview is cached per
 * URL, not per reader (0137; the /completed precedent).
 *
 * Its own module, imported only by the Server Component page and the share
 * card, so it ships to no client bundle (the signInCopy.ts / accountCopy.ts
 * precedent).
 *
 * New copy, pending owner/partner review; the Russian is pending partner review.
 */
export const inviteMeta = {
  metaTitle: "Your invite",
  /** Share preview (docs/decisions/0137): "Invite to <course> · Alina Cher". */
  metaTitleFor: (courseTitle: string) => `Invite to ${courseTitle}`,
  metaDescriptionFor: (courseTitle: string) => `You’re invited to join ${courseTitle}.`,
  ogEyebrow: "You’re invited",
} as const;

type TitleBody = { title: string; body: string };

export type InviteCopy = {
  eyebrow: string;
  tier: { basic: string; extended: string };
  pending: {
    title: string;
    signedOutBody: string;
    signedOutCta: string;
    /** Followed by the learner's email. */
    joiningAs: string;
    joiningSignedIn: string;
    /** "Not you? [Sign out] and sign in…": the button signs out and returns here (SHELL-040). */
    otherAccount: SignOutLineCopy;
    join: string;
  };
  alreadyEnrolled: TitleBody;
  claimedByYou: TitleBody;
  used: TitleBody;
  expired: TitleBody;
  revoked: TitleBody;
  notFound: TitleBody;
  goToCourse: string;
  home: string;
};

export const inviteCopy: Record<SurfaceLang, InviteCopy> = {
  en: {
    eyebrow: "Invite",
    tier: { basic: "Basic", extended: "Extended, with live calls" },
    pending: {
      title: "You’re invited to join this course",
      signedOutBody: "Sign in or create an account to join. Use the account you want to study with.",
      signedOutCta: "Sign in or create an account",
      joiningAs: "You’ll join as",
      joiningSignedIn: "You’ll join with the account you’re signed in to.",
      otherAccount: { before: "Not you?", signOut: "Sign out", after: "and sign in with the right account." },
      join: "Join the course",
    },
    alreadyEnrolled: {
      title: "You’re already in this course",
      body: "This account has already joined this run, so the invite wasn’t used. You can pass it back to the person who sent it.",
    },
    claimedByYou: {
      title: "You’ve joined this course",
      body: "This invite is already linked to your account.",
    },
    used: {
      title: "This invite has already been used",
      body: "Each invite link works once. If it was meant for you, ask the person who sent it for a new one.",
    },
    expired: {
      title: "This invite has expired",
      body: "Ask the person who sent it for a new link.",
    },
    revoked: {
      title: "This invite was cancelled",
      body: "If you think this is a mistake, ask the person who sent it.",
    },
    notFound: {
      title: "This invite link isn’t valid",
      body: "Check that you opened the whole link, or ask the person who sent it for a new one.",
    },
    goToCourse: "Go to the course",
    home: "Go to the home page",
  },
  ru: {
    eyebrow: "Приглашение",
    tier: { basic: "Базовый", extended: "Расширенный, с созвонами" },
    pending: {
      title: "Вас пригласили на этот курс",
      signedOutBody: "Войдите или создайте аккаунт, чтобы присоединиться. Используйте тот, с которым будете учиться.",
      signedOutCta: "Войти или создать аккаунт",
      joiningAs: "Вы присоединитесь как",
      joiningSignedIn: "Вы присоединитесь с аккаунтом, в который вошли.",
      otherAccount: { before: "Это не вы?", signOut: "Выйдите", after: "и войдите в нужный аккаунт." },
      join: "Присоединиться к курсу",
    },
    alreadyEnrolled: {
      title: "Вы уже на этом курсе",
      body: "Этот аккаунт уже в этом потоке, поэтому приглашение не использовано. Его можно вернуть тому, кто его прислал.",
    },
    claimedByYou: {
      title: "Вы присоединились к курсу",
      body: "Это приглашение уже связано с вашим аккаунтом.",
    },
    used: {
      title: "Это приглашение уже использовали",
      body: "Каждая ссылка работает один раз. Если она была для вас, попросите новую у того, кто её прислал.",
    },
    expired: {
      title: "Срок действия приглашения истёк",
      body: "Попросите новую ссылку у того, кто прислал приглашение.",
    },
    revoked: {
      title: "Приглашение отменено",
      body: "Если это ошибка, напишите тому, кто его прислал.",
    },
    notFound: {
      title: "Эта ссылка не работает",
      body: "Проверьте, что открыли ссылку целиком, или попросите новую у того, кто её прислал.",
    },
    goToCourse: "Перейти к курсу",
    home: "На главную",
  },
};
