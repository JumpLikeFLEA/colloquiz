import type { SurfaceLang } from "./surfaceLang";

const FORMATS: Record<SurfaceLang, Intl.NumberFormat> = {
  en: new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }),
  ru: new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 }),
};

/**
 * Points on the completion cards: partial credit makes them fractional ("1.5 of 2"). The decimal
 * follows the lesson's language since docs/decisions/0364: a point in English, the Russian comma
 * ("1,5 из 2") in Russian, which is what the card showed before 0080 made lesson chrome English.
 */
export function formatPoints(n: number, lang: SurfaceLang): string {
  return FORMATS[lang].format(n);
}
