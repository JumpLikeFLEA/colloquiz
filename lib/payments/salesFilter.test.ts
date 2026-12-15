import { describe, expect, it } from "vitest";
import type { PricedCourse } from "./sales";
import { DEFAULT_PRICES_FILTERS, filterPricedCourses, isDefaultPricesFilters } from "./salesFilter";

const offer = { id: "x", currency: "EUR" as const, amountMinor: 1900, lavaOfferId: "lava-1" };
const COURSES: PricedCourse[] = [
  { id: "a", title: "Future  Imperfect", published: true, offers: [offer] },
  { id: "b", title: "Small Talk", published: true, offers: [] },
  { id: "c", title: "Phrasal Verbs", published: false, offers: [offer] },
  { id: "d", title: "Small Wins", published: false, offers: [] },
];

const ids = (f: Partial<typeof DEFAULT_PRICES_FILTERS>) =>
  filterPricedCourses(COURSES, { ...DEFAULT_PRICES_FILTERS, ...f }).map((c) => c.id);

describe("filterPricedCourses", () => {
  it("keeps every course, in order, with nothing picked", () => {
    expect(ids({})).toEqual(["a", "b", "c", "d"]);
  });

  it("filters by published and draft", () => {
    expect(ids({ status: "published" })).toEqual(["a", "b"]);
    expect(ids({ status: "draft" })).toEqual(["c", "d"]);
  });

  it("filters by on sale and not on sale", () => {
    expect(ids({ sale: "on" })).toEqual(["a", "c"]);
    expect(ids({ sale: "off" })).toEqual(["b", "d"]);
  });

  it("matches the title case-insensitively, whitespace collapsed", () => {
    expect(ids({ q: "  small " })).toEqual(["b", "d"]);
    expect(ids({ q: "future imperfect" })).toEqual(["a"]);
    expect(ids({ q: "nothing like it" })).toEqual([]);
  });

  it("combines the three", () => {
    expect(ids({ q: "small", status: "draft", sale: "off" })).toEqual(["d"]);
    expect(ids({ q: "small", status: "draft", sale: "on" })).toEqual([]);
  });
});

describe("isDefaultPricesFilters", () => {
  it("is true with nothing picked or only spaces typed", () => {
    expect(isDefaultPricesFilters(DEFAULT_PRICES_FILTERS)).toBe(true);
    expect(isDefaultPricesFilters({ ...DEFAULT_PRICES_FILTERS, q: "   " })).toBe(true);
  });

  it("is false once anything is picked", () => {
    expect(isDefaultPricesFilters({ ...DEFAULT_PRICES_FILTERS, q: "a" })).toBe(false);
    expect(isDefaultPricesFilters({ ...DEFAULT_PRICES_FILTERS, status: "draft" })).toBe(false);
    expect(isDefaultPricesFilters({ ...DEFAULT_PRICES_FILTERS, sale: "on" })).toBe(false);
  });
});
