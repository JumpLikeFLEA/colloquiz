/**
 * SHELL-041 (docs/decisions/0271, 0275): the landing catalogue's filters, as pure functions.
 *
 * Three groups: level, topic, price. A learner may pick several in a group; a course
 * matches when it matches ANY pick in every group that has one (OR within, AND across);
 * a group with no pick imposes nothing, so nothing picked shows every course.
 * Filtering is never a gate and decides nothing about access.
 *
 * The selection is the URL: `?level=A2,B1&topic=songs,idioms&price=free`. Parsing drops
 * unknown values, duplicates and wrong case, and serialising writes one canonical order
 * (levels in CEFR order, topics in the topics' position order, free before paid), so a
 * shared link is stable.
 */
import { CEFR_LEVELS, type CefrLevel } from "./courseLevels";
import type { CataloguePrice } from "./catalogueSummary";

export const CATALOGUE_PRICES: readonly CataloguePrice[] = ["free", "paid"];

export type CatalogueTopic = { code: string; labelEn: string; labelRu: string; position: number };

export type FilterSelection = {
  levels: CefrLevel[];
  topics: string[];
  prices: CataloguePrice[];
};

export const EMPTY_SELECTION: FilterSelection = { levels: [], topics: [], prices: [] };

export type FilterableCourse = {
  level: CefrLevel;
  price: CataloguePrice | null;
  /** Codes of the ACTIVE topics the course has. */
  topics: readonly string[];
};

export type FilterGroup = "level" | "topic" | "price";

export function isEmptySelection(s: FilterSelection): boolean {
  return s.levels.length === 0 && s.topics.length === 0 && s.prices.length === 0;
}

function csv(raw: string | string[] | undefined): string[] {
  const joined = Array.isArray(raw) ? raw.join(",") : (raw ?? "");
  return joined.split(",").map((v) => v.trim()).filter(Boolean);
}

function byPosition(a: CatalogueTopic, b: CatalogueTopic): number {
  return a.position - b.position || a.code.localeCompare(b.code);
}

/** `topics` are the ACTIVE topics: a retired or unknown code is dropped. */
export function parseSelection(
  params: Record<string, string | string[] | undefined>,
  topics: readonly CatalogueTopic[],
): FilterSelection {
  const levelSet = new Set(csv(params.level));
  const topicSet = new Set(csv(params.topic));
  const priceSet = new Set(csv(params.price));
  return {
    // Case matters: "a2" is not a level, so it is dropped rather than repaired.
    levels: CEFR_LEVELS.filter((l) => levelSet.has(l)),
    topics: [...topics].sort(byPosition).map((t) => t.code).filter((c) => topicSet.has(c)),
    prices: CATALOGUE_PRICES.filter((p) => priceSet.has(p)),
  };
}

/** The query string for a selection, canonical order, "" when nothing is picked (no leading "?"). */
export function serializeSelection(s: FilterSelection, topics: readonly CatalogueTopic[]): string {
  const order = new Map([...topics].sort(byPosition).map((t, i) => [t.code, i]));
  const parts: string[] = [];
  // Encoded: "B1+" written raw would read back as "B1 " ("+" is a space in a query string).
  if (s.levels.length) parts.push(`level=${CEFR_LEVELS.filter((l) => s.levels.includes(l)).map(encodeURIComponent).join(",")}`);
  if (s.topics.length) {
    const sorted = [...new Set(s.topics)].sort((a, b) => (order.get(a) ?? 1e9) - (order.get(b) ?? 1e9));
    parts.push(`topic=${sorted.join(",")}`);
  }
  if (s.prices.length) parts.push(`price=${CATALOGUE_PRICES.filter((p) => s.prices.includes(p)).join(",")}`);
  return parts.join("&");
}

export function matches(course: FilterableCourse, s: FilterSelection): boolean {
  if (s.levels.length && !s.levels.includes(course.level)) return false;
  if (s.topics.length && !course.topics.some((t) => s.topics.includes(t))) return false;
  if (s.prices.length && (course.price === null || !s.prices.includes(course.price))) return false;
  return true;
}

export function filterCourses<T extends FilterableCourse>(courses: readonly T[], s: FilterSelection): T[] {
  return courses.filter((c) => matches(c, s));
}

/** `s` with `value` toggled in its group. */
export function toggleValue(s: FilterSelection, group: FilterGroup, value: string): FilterSelection {
  const flip = <V extends string>(list: V[], v: V): V[] => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  if (group === "level") return { ...s, levels: flip(s.levels, value as CefrLevel) };
  if (group === "topic") return { ...s, topics: flip(s.topics, value) };
  return { ...s, prices: flip(s.prices, value as CataloguePrice) };
}

/** `s` with `group` replaced by the single value (the count rule's probe). */
function withOnly(s: FilterSelection, group: FilterGroup, value: string): FilterSelection {
  if (group === "level") return { ...s, levels: [value as CefrLevel] };
  if (group === "topic") return { ...s, topics: [value] };
  return { ...s, prices: [value as CataloguePrice] };
}

export type FilterChip = {
  value: string;
  selected: boolean;
  /** null while selected (it shows ×). */
  count: number | null;
};
export type FilterChips = { levels: FilterChip[]; topics: FilterChip[]; prices: FilterChip[] };

/**
 * The chips to draw. A chip exists only when at least one listed course carries its value,
 * and a group only when it has two or more chips. A selected chip stays even if no course
 * carries it (so a link can always be undone) and counts null. An unselected chip counts
 * the courses that would match with its group's selection replaced by that chip alone,
 * the other groups unchanged: the number it would show if tapped on its own.
 */
export function buildChips(
  courses: readonly FilterableCourse[],
  topics: readonly CatalogueTopic[],
  s: FilterSelection,
): FilterChips {
  const chip = (group: FilterGroup, value: string, selected: boolean): FilterChip => ({
    value,
    selected,
    count: selected ? null : filterCourses(courses, withOnly(s, group, value)).length,
  });
  const orderedTopics = [...topics].sort(byPosition).map((t) => t.code);

  const levelsHere: string[] = CEFR_LEVELS.filter((l) => s.levels.includes(l) || courses.some((c) => c.level === l));
  const topicsHere = orderedTopics.filter((t) => s.topics.includes(t) || courses.some((c) => c.topics.includes(t)));
  const pricesHere: string[] = CATALOGUE_PRICES.filter((p) => s.prices.includes(p) || courses.some((c) => c.price === p));

  const group = (g: FilterGroup, values: readonly string[], picked: readonly string[]): FilterChip[] =>
    values.length >= 2 ? values.map((v) => chip(g, v, picked.includes(v))) : [];

  return {
    levels: group("level", levelsHere, s.levels),
    topics: group("topic", topicsHere, s.topics),
    prices: group("price", pricesHere, s.prices),
  };
}

/** The card's topics: the selected ones first, then position order. Unknown codes are dropped. */
export function cardTopics(
  courseCodes: readonly string[],
  topics: readonly CatalogueTopic[],
  selected: readonly string[],
): CatalogueTopic[] {
  const mine = new Set(courseCodes);
  const rank = (t: CatalogueTopic) => (selected.includes(t.code) ? 0 : 1);
  return topics.filter((t) => mine.has(t.code)).sort((a, b) => rank(a) - rank(b) || byPosition(a, b));
}
