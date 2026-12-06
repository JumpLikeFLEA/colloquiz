// Studio's course-list filters (ad hoc, 2026-12-07; docs/ui-decisions.md
// "Studio course lists: filters"). Two lists use them:
//
// - /studio/courses: a title search, status (published / draft), a creation
//   window and a sort;
// - /studio/catalogue: status only, with "listed" and "not listed" beside
//   published and draft (owner, 2026-12-07: no creation date there).
//
// The filters live in the URL, as the review queue's do (VOICE-006), so a
// reload or a shared link lands on the same view. Everything here is pure:
// unknown values fall back to the default, and the caller passes `now`, so
// the server renders the list once and the client never re-filters it.

type Params = Record<string, string | string[] | undefined>;

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

function pick<T extends string>(allowed: readonly T[], v: string | undefined, fallback: T): T {
  return v !== undefined && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
}

function query(entries: [string, string][]): string {
  if (entries.length === 0) return "";
  return `?${new URLSearchParams(entries).toString()}`;
}

// ── /studio/courses ──────────────────────────────────────────────────────

export const COURSE_STATUSES = ["all", "published", "draft"] as const;
export type CourseStatusFilter = (typeof COURSE_STATUSES)[number];

/** Rolling windows, so the answer does not depend on a time zone. */
export const CREATED_WINDOWS = ["any", "7d", "30d", "90d", "365d"] as const;
export type CreatedWindow = (typeof CREATED_WINDOWS)[number];

const WINDOW_DAYS: Record<Exclude<CreatedWindow, "any">, number> = { "7d": 7, "30d": 30, "90d": 90, "365d": 365 };

/** "title" is the list's order before filters existed, so it is the default. */
export const COURSE_SORTS = ["title", "newest", "oldest"] as const;
export type CourseSort = (typeof COURSE_SORTS)[number];

/** Longest title search kept from the URL; a course title is at most 120. */
export const TITLE_QUERY_MAX = 120;

export type CoursesFilters = { q: string; status: CourseStatusFilter; created: CreatedWindow; sort: CourseSort };

export const DEFAULT_COURSES_FILTERS: CoursesFilters = { q: "", status: "all", created: "any", sort: "title" };

/** Trimmed, inner whitespace collapsed, cut to TITLE_QUERY_MAX. */
export function normaliseTitleQuery(raw: string | undefined): string {
  return (raw ?? "").trim().replace(/\s+/g, " ").slice(0, TITLE_QUERY_MAX);
}

function titleMatches(title: string, q: string): boolean {
  if (q === "") return true;
  return title.replace(/\s+/g, " ").toLocaleLowerCase().includes(q.toLocaleLowerCase());
}

export function parseCoursesFilters(params: Params): CoursesFilters {
  return {
    q: normaliseTitleQuery(first(params.q)),
    status: pick(COURSE_STATUSES, first(params.status), "all"),
    created: pick(CREATED_WINDOWS, first(params.created), "any"),
    sort: pick(COURSE_SORTS, first(params.sort), "title"),
  };
}

/** The query string for `f`, defaults left out ("" when nothing is picked). */
export function coursesFiltersQuery(f: CoursesFilters): string {
  const entries: [string, string][] = [];
  if (f.q !== "") entries.push(["q", f.q]);
  if (f.status !== "all") entries.push(["status", f.status]);
  if (f.created !== "any") entries.push(["created", f.created]);
  if (f.sort !== "title") entries.push(["sort", f.sort]);
  return query(entries);
}

/** True when a filter narrows the list. The sort alone hides nothing. */
export function coursesFiltersNarrow(f: CoursesFilters): boolean {
  return f.q !== "" || f.status !== "all" || f.created !== "any";
}

type CourseRow = { title: string; status: "draft" | "published"; createdAt: string };

function createdMs(row: CourseRow): number {
  const ms = Date.parse(row.createdAt);
  return Number.isNaN(ms) ? 0 : ms;
}

export function applyCoursesFilters<T extends CourseRow>(rows: readonly T[], f: CoursesFilters, now: Date): T[] {
  const since = f.created === "any" ? null : now.getTime() - WINDOW_DAYS[f.created] * 24 * 60 * 60 * 1000;
  const kept = rows.filter(
    (r) =>
      titleMatches(r.title, f.q) &&
      (f.status === "all" || r.status === f.status) &&
      (since === null || createdMs(r) >= since),
  );
  if (f.sort === "title") return kept; // already in title order from the read
  const sign = f.sort === "newest" ? -1 : 1;
  return [...kept].sort((a, b) => sign * (createdMs(a) - createdMs(b)) || a.title.localeCompare(b.title));
}

// ── /studio/catalogue ────────────────────────────────────────────────────

/** "unlisted" is a published course not in the catalogue: a draft cannot be
 * listed at all, so it is under "draft", not here. */
export const CATALOGUE_STATUSES = ["all", "published", "draft", "listed", "unlisted"] as const;
export type CatalogueStatusFilter = (typeof CATALOGUE_STATUSES)[number];

export function parseCatalogueStatus(params: Params): CatalogueStatusFilter {
  return pick(CATALOGUE_STATUSES, first(params.status), "all");
}

export function catalogueStatusQuery(s: CatalogueStatusFilter): string {
  return s === "all" ? "" : query([["status", s]]);
}

export function applyCatalogueStatus<T extends { published: boolean; listed: boolean }>(
  rows: readonly T[],
  s: CatalogueStatusFilter,
): T[] {
  switch (s) {
    case "all":
      return [...rows];
    case "published":
      return rows.filter((r) => r.published);
    case "draft":
      return rows.filter((r) => !r.published);
    case "listed":
      return rows.filter((r) => r.listed);
    case "unlisted":
      return rows.filter((r) => r.published && !r.listed);
  }
}
