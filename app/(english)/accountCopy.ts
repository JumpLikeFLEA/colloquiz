import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";

/**
 * The account pill's strings (SHELL-040, docs/decisions/0252), in both
 * languages because each English page picks its own: the landing, the
 * catalogue, the course page and the My learning pages follow the EN/RU toggle,
 * the lesson page is always English for now (docs/decisions/0080, 0361).
 *
 * Imported only by Server Components (AccountPill and the pages that render
 * it), so neither language reaches a client bundle; keep it out of Client
 * Components (docs/decisions/0079, "Budget").
 */
type AccountStrings = {
  /** The pill's visible label and the name of the place it opens (/my): "My learning" /
   * «Моё обучение» since docs/decisions/0361 (it was «Кабинет»). */
  label: string;
  /** An editor's pill menu (0362): its second item. "Studio" is its name in both languages. */
  studio: string;
  /** The tooltip, before the email: "Signed in as gleb@…". */
  signedInAs: string;
  /** The tooltip when the session carries no email or username. */
  signedIn: string;
  /** Added to the accessible name while a reply is unread: "Unread messages: 2". */
  unreadLabel: string;
};

export const accountCopy: Record<SurfaceLang, AccountStrings> = {
  ru: {
    label: "Моё обучение",
    studio: "Studio",
    signedInAs: "Вы вошли как",
    signedIn: "Вы вошли в аккаунт",
    unreadLabel: "Непрочитанные сообщения:",
  },
  en: {
    label: "My learning",
    studio: "Studio",
    signedInAs: "Signed in as",
    signedIn: "You are signed in",
    unreadLabel: "Unread messages:",
  },
};
