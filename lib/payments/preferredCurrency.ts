/**
 * The buy page's preselected currency from the visitor's country (VIS-008, docs/decisions/0327).
 * Vercel sends the country as `x-vercel-ip-country`, an ISO 3166-1 alpha-2 code. It only picks
 * which radio starts checked: every buyer may choose either currency, and the consent box is
 * required of everyone (0317 Decision 1).
 *
 *   EU and EEA members, plus Switzerland -> EUR
 *   any other two-letter code            -> USD
 *   no header, or not a country code     -> null (no preference: the page keeps EUR first)
 *
 * `XX` and `ZZ` are user-assigned codes ("unknown"), not countries, so they give no preference.
 * Euro-using territories outside the EU and EEA (Montenegro, Kosovo, Andorra...) get USD: the
 * card names EU and EEA plus Switzerland only (0327).
 */

import type { OfferCurrency } from "./checkout";

/** The 27 EU members, Iceland, Liechtenstein and Norway (EEA), and Switzerland. */
export const EUR_COUNTRIES: ReadonlySet<string> = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE",
  "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE",
  "IS", "LI", "NO",
  "CH",
]);

const NOT_A_COUNTRY = new Set(["XX", "ZZ"]);

export function preferredCurrency(country: string | null | undefined): OfferCurrency | null {
  const code = (country ?? "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code) || NOT_A_COUNTRY.has(code)) return null;
  return EUR_COUNTRIES.has(code) ? "EUR" : "USD";
}

/** The currency that starts checked: the preferred one when it is offered, else the first offer. */
export function initialCurrency(
  offered: readonly OfferCurrency[],
  preferred: OfferCurrency | null,
): OfferCurrency | null {
  if (preferred && offered.includes(preferred)) return preferred;
  return offered[0] ?? null;
}
