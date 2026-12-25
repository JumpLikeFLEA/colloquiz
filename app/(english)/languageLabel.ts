import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";

/**
 * The accessible name of the EN/RU switch's group (`LanguageToggle`'s `label`) on the pages that
 * got the switch in docs/decisions/0363: /start, /dino, /practice, checkout and its return page,
 * What's next, /completed, /join, /pass and /invite, and since 0364 the lesson band (lessons, the
 * preview, the Visitor view) and /runs, and since 0365 the sign-in frame. One shared pair rather than a label in each
 * page's copy module; the landing, catalogue, course page and My learning keep their own copy's
 * label, which reads the same.
 *
 * Its own module, so a Server Component imports two strings and not a page's copy object.
 */
export const LANGUAGE_LABEL: Record<SurfaceLang, string> = { en: "Language", ru: "Язык" };
