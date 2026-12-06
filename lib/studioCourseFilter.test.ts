import { describe, expect, it } from "vitest";
import {
  applyCatalogueStatus,
  applyCoursesFilters,
  catalogueStatusQuery,
  coursesFiltersNarrow,
  coursesFiltersQuery,
  DEFAULT_COURSES_FILTERS,
  parseCatalogueStatus,
  parseCoursesFilters,
} from "./studioCourseFilter";

const NOW = new Date("2026-12-07T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const ago = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString();

// In title order, as listAuthoredCourses returns them.
const COURSES = [
  { title: "Alpha", status: "published" as const, createdAt: ago(400) },
  { title: "Bravo", status: "draft" as const, createdAt: ago(3) },
  { title: "Charlie", status: "published" as const, createdAt: ago(20) },
  { title: "Delta", status: "draft" as const, createdAt: ago(60) },
];

const titles = (rows: { title: string }[]) => rows.map((r) => r.title);

describe("parseCoursesFilters", () => {
  it("reads every known value", () => {
    expect(parseCoursesFilters({ q: "alp", status: "draft", created: "30d", sort: "newest" })).toEqual({
      q: "alp",
      status: "draft",
      created: "30d",
      sort: "newest",
    });
  });

  it("falls back to the defaults on unknown, missing or repeated values", () => {
    expect(parseCoursesFilters({})).toEqual(DEFAULT_COURSES_FILTERS);
    expect(parseCoursesFilters({ status: "archived", created: "2d", sort: "x" })).toEqual(DEFAULT_COURSES_FILTERS);
    expect(parseCoursesFilters({ status: ["published", "draft"] }).status).toBe("published");
  });
});

describe("coursesFiltersQuery", () => {
  it("leaves out defaults and round-trips through the parser", () => {
    expect(coursesFiltersQuery(DEFAULT_COURSES_FILTERS)).toBe("");
    const f = { q: "new year & me", status: "published", created: "7d", sort: "oldest" } as const;
    const q = coursesFiltersQuery(f);
    expect(q).toBe("?q=new+year+%26+me&status=published&created=7d&sort=oldest");
    expect(parseCoursesFilters(Object.fromEntries(new URLSearchParams(q.slice(1))))).toEqual(f);
  });
});

describe("coursesFiltersNarrow", () => {
  it("is false for the sort alone", () => {
    expect(coursesFiltersNarrow({ ...DEFAULT_COURSES_FILTERS, sort: "newest" })).toBe(false);
    expect(coursesFiltersNarrow({ ...DEFAULT_COURSES_FILTERS, status: "draft" })).toBe(true);
    expect(coursesFiltersNarrow({ ...DEFAULT_COURSES_FILTERS, created: "90d" })).toBe(true);
    expect(coursesFiltersNarrow({ ...DEFAULT_COURSES_FILTERS, q: "a" })).toBe(true);
  });
});

describe("title search", () => {
  it("normalises the query from the URL", () => {
    expect(parseCoursesFilters({ q: "  Bra   vo  " }).q).toBe("Bra vo");
    expect(parseCoursesFilters({ q: "   " }).q).toBe("");
    expect(parseCoursesFilters({ q: "x".repeat(200) }).q).toHaveLength(120);
    expect(parseCoursesFilters({ q: ["first", "second"] }).q).toBe("first");
  });

  it("matches part of the title, ignoring case and runs of spaces", () => {
    const f = (q: string) => ({ ...DEFAULT_COURSES_FILTERS, q });
    expect(titles(applyCoursesFilters(COURSES, f("ar"), NOW))).toEqual(["Charlie"]);
    expect(titles(applyCoursesFilters(COURSES, f("A"), NOW))).toEqual(["Alpha", "Bravo", "Charlie", "Delta"]);
    expect(titles(applyCoursesFilters(COURSES, f("zulu"), NOW))).toEqual([]);
    const ru = [{ title: "Новый  Год", status: "draft" as const, createdAt: ago(1) }];
    expect(titles(applyCoursesFilters(ru, f("новый год"), NOW))).toEqual(["Новый  Год"]);
  });

  it("combines with status", () => {
    expect(
      titles(applyCoursesFilters(COURSES, { ...DEFAULT_COURSES_FILTERS, q: "a", status: "draft" }, NOW)),
    ).toEqual(["Bravo", "Delta"]);
  });
});

describe("applyCoursesFilters", () => {
  it("returns every course in title order by default", () => {
    expect(titles(applyCoursesFilters(COURSES, DEFAULT_COURSES_FILTERS, NOW))).toEqual([
      "Alpha",
      "Bravo",
      "Charlie",
      "Delta",
    ]);
  });

  it("filters by status", () => {
    expect(titles(applyCoursesFilters(COURSES, { ...DEFAULT_COURSES_FILTERS, status: "published" }, NOW))).toEqual([
      "Alpha",
      "Charlie",
    ]);
    expect(titles(applyCoursesFilters(COURSES, { ...DEFAULT_COURSES_FILTERS, status: "draft" }, NOW))).toEqual([
      "Bravo",
      "Delta",
    ]);
  });

  it("filters by creation window, the boundary included", () => {
    const f = (created: "7d" | "30d" | "90d" | "365d") => ({ ...DEFAULT_COURSES_FILTERS, created });
    expect(titles(applyCoursesFilters(COURSES, f("7d"), NOW))).toEqual(["Bravo"]);
    expect(titles(applyCoursesFilters(COURSES, f("30d"), NOW))).toEqual(["Bravo", "Charlie"]);
    expect(titles(applyCoursesFilters(COURSES, f("90d"), NOW))).toEqual(["Bravo", "Charlie", "Delta"]);
    expect(titles(applyCoursesFilters(COURSES, f("365d"), NOW))).toEqual(["Bravo", "Charlie", "Delta"]);
    const edge = [{ title: "Edge", status: "draft" as const, createdAt: ago(7) }];
    expect(titles(applyCoursesFilters(edge, f("7d"), NOW))).toEqual(["Edge"]);
  });

  it("sorts newest and oldest first, ties by title", () => {
    expect(titles(applyCoursesFilters(COURSES, { ...DEFAULT_COURSES_FILTERS, sort: "newest" }, NOW))).toEqual([
      "Bravo",
      "Charlie",
      "Delta",
      "Alpha",
    ]);
    expect(titles(applyCoursesFilters(COURSES, { ...DEFAULT_COURSES_FILTERS, sort: "oldest" }, NOW))).toEqual([
      "Alpha",
      "Delta",
      "Charlie",
      "Bravo",
    ]);
    const tie = [
      { title: "Zed", status: "draft" as const, createdAt: ago(1) },
      { title: "Amy", status: "draft" as const, createdAt: ago(1) },
    ];
    expect(titles(applyCoursesFilters(tie, { ...DEFAULT_COURSES_FILTERS, sort: "newest" }, NOW))).toEqual(["Amy", "Zed"]);
  });

  it("combines status, window and sort, and can match nothing", () => {
    expect(
      titles(applyCoursesFilters(COURSES, { q: "", status: "published", created: "90d", sort: "newest" }, NOW)),
    ).toEqual(["Charlie"]);
    expect(applyCoursesFilters(COURSES, { q: "", status: "published", created: "7d", sort: "title" }, NOW)).toEqual([]);
  });

  it("does not reorder the caller's array", () => {
    const rows = [...COURSES];
    applyCoursesFilters(rows, { ...DEFAULT_COURSES_FILTERS, sort: "newest" }, NOW);
    expect(titles(rows)).toEqual(["Alpha", "Bravo", "Charlie", "Delta"]);
  });
});

describe("catalogue status", () => {
  const ROWS = [
    { title: "Listed", published: true, listed: true },
    { title: "Link only", published: true, listed: false },
    { title: "Draft", published: false, listed: false },
  ];

  it("parses known values and falls back to all", () => {
    expect(parseCatalogueStatus({ status: "unlisted" })).toBe("unlisted");
    expect(parseCatalogueStatus({ status: "nope" })).toBe("all");
    expect(parseCatalogueStatus({})).toBe("all");
  });

  it("builds the query", () => {
    expect(catalogueStatusQuery("all")).toBe("");
    expect(catalogueStatusQuery("listed")).toBe("?status=listed");
  });

  it("filters each status; not listed leaves drafts out", () => {
    expect(titles(applyCatalogueStatus(ROWS, "all"))).toEqual(["Listed", "Link only", "Draft"]);
    expect(titles(applyCatalogueStatus(ROWS, "published"))).toEqual(["Listed", "Link only"]);
    expect(titles(applyCatalogueStatus(ROWS, "draft"))).toEqual(["Draft"]);
    expect(titles(applyCatalogueStatus(ROWS, "listed"))).toEqual(["Listed"]);
    expect(titles(applyCatalogueStatus(ROWS, "unlisted"))).toEqual(["Link only"]);
  });
});
