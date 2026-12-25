import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { parseSurfaceLang, SURFACE_LANG_COOKIE, type SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { LanguageToggle } from "@/app/(english)/LanguageToggle";
import { LANGUAGE_LABEL } from "@/app/(english)/languageLabel";
import type { AuthCopy } from "./authCopy";
import { authCopyRu } from "./authCopyRu";

/** What a sign-in screen takes on the Floyd entry (docs/decisions/0365). */
export type FloydAuthProps = { lang: SurfaceLang; copy?: AuthCopy; toggle: ReactNode };

/**
 * The saved EN/RU choice, the Russian copy for "ru" (none for "en": the screens' default is
 * English) and the shared switch, for the Floyd entry: `/login` and `/signup` with
 * `isEnglishSurfaceEntry(next)`, and `/reset-password` for everyone. The Colloquiz entry never
 * calls this, so it stays English with no switch whatever the cookie says.
 *
 * Server only: it reads the cookie and is the one importer of the Russian copy besides the
 * pages' tests, so the Russian strings travel in the server render, never in a static chunk.
 */
export async function floydAuthProps(): Promise<FloydAuthProps> {
  const lang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);
  const toggle = <LanguageToggle lang={lang} label={LANGUAGE_LABEL[lang]} tall />;
  return lang === "ru" ? { lang, copy: authCopyRu, toggle } : { lang, toggle };
}
