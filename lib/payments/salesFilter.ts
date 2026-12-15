/**
 * The Sales page's Prices filters (PAY-007 addition, docs/ui-decisions.md): published or draft,
 * on sale or not, and a title search. Every priced course is already on the page, so this runs
 * in the browser; the title match is the course list's (lib/studioCourseFilter.ts).
 */

import { normaliseTitleQuery } from "../studioCourseFilter";
import type { PricedCourse } from "./sales";

export const PRICE_STATUSES = ["all", "published", "draft"] as const;
export type PriceStatusFilter = (typeof PRICE_STATUSES)[number];

export const PRICE_SALES = ["all", "on", "off"] as const;
export type PriceSaleFilter = (typeof PRICE_SALES)[number];

export type PricesFilters = { q: string; status: PriceStatusFilter; sale: PriceSaleFilter };

export const DEFAULT_PRICES_FILTERS: PricesFilters = { q: "", status: "all", sale: "all" };

export function isDefaultPricesFilters(f: PricesFilters): boolean {
  return normaliseTitleQuery(f.q) === "" && f.status === "all" && f.sale === "all";
}

export function filterPricedCourses(courses: PricedCourse[], f: PricesFilters): PricedCourse[] {
  const q = normaliseTitleQuery(f.q).toLocaleLowerCase();
  return courses.filter((c) => {
    if (f.status === "published" && !c.published) return false;
    if (f.status === "draft" && c.published) return false;
    const onSale = c.offers.length > 0;
    if (f.sale === "on" && !onSale) return false;
    if (f.sale === "off" && onSale) return false;
    return q === "" || c.title.replace(/\s+/g, " ").toLocaleLowerCase().includes(q);
  });
}
