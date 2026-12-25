import type { SurfaceLang } from "../alliengll/surfaceLang";
import { pluralize, type PluralForms } from "../pluralCategory";

/**
 * Keep Talking's facts line (docs/decisions/0366): "Take 1", "48 seconds", "3 long pauses". The
 * forms come from lib/keepTalking/copy.ts through the page; the plural category is the platform's
 * Intl.PluralRules (lib/pluralCategory), so it costs the player no bundle bytes beyond this file.
 */

/** `{n}` in a template, replaced by the number. */
export function fillN(template: string, n: number): string {
  return template.replace(/\{n\}/g, String(n));
}

/** "1 second", "5 секунд": the count with the noun that agrees with it. */
export function countText(forms: PluralForms, lang: SurfaceLang, n: number): string {
  return fillN(pluralize(n, lang, forms), n);
}
