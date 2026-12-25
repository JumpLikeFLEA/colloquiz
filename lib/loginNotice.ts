import type { SurfaceLang } from "./alliengll/surfaceLang";
import { isEnglishSurfaceEntry } from "./authRedirect";

const NOTICE_MESSAGES: Record<string, string> = {
  confirmed_sign_in: "Your email has been confirmed. Please sign in with your password.",
  account_deleted: "Your account has been closed and your personal details erased. Thanks for using Colloquiz.",
};

/**
 * The English sign-in entry (a `next` outside /app, which shows the Alina
 * Cher panel, docs/decisions/0135) gets the same notice without the Colloquiz
 * name: `/my/settings` sends a deleted account to
 * `/login?next=/&notice=account_deleted` (docs/decisions/0181 Decision 6).
 */
const ENGLISH_ENTRY_NOTICES: Record<string, string> = {
  account_deleted: "Your account has been closed and your personal details erased.",
};

/**
 * The Floyd entry in Russian (docs/decisions/0365), pending the partner's review. This module is
 * imported by the login page only (a Server Component), so these never reach a static chunk.
 */
const RUSSIAN_ENTRY_NOTICES: Record<string, string> = {
  confirmed_sign_in: "Email подтверждён. Войдите со своим паролем.",
  account_deleted: "Ваш аккаунт закрыт, личные данные удалены.",
};

/**
 * The notice /login shows for `?notice=`, or null for an unknown one. Own
 * keys only: `?notice=toString` must not find Object.prototype's. `lang` is the
 * saved EN/RU choice; it counts only on the Floyd entry (0365): the Colloquiz
 * entry stays English whatever the cookie says.
 */
export function loginNotice(notice: string | undefined, next: string | undefined, lang: SurfaceLang = "en"): string | null {
  if (!notice) return null;
  const floyd = isEnglishSurfaceEntry(next);
  if (floyd && lang === "ru") return Object.hasOwn(RUSSIAN_ENTRY_NOTICES, notice) ? RUSSIAN_ENTRY_NOTICES[notice] : null;
  if (floyd && Object.hasOwn(ENGLISH_ENTRY_NOTICES, notice)) return ENGLISH_ENTRY_NOTICES[notice];
  return Object.hasOwn(NOTICE_MESSAGES, notice) ? NOTICE_MESSAGES[notice] : null;
}
