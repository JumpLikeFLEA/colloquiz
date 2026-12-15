import { describe, expect, it } from "vitest";
import { ORDER_STATUSES } from "./sales";
import {
  BUYER_QUERY_MAX,
  chargebackCutoff,
  isSearching,
  monthBounds,
  parseSalesParams,
  safeSearchTerm,
  salesHref,
  statusesIn,
  stuckCutoff,
} from "./salesQuery";

const NOW = new Date("2026-12-15T12:00:00Z");

describe("parseSalesParams", () => {
  it("defaults to the Orders tab, this month, no search, every status", () => {
    expect(parseSalesParams({}, NOW)).toEqual({ tab: "orders", month: "2026-12", q: "", status: "all" });
  });
  it("reads a valid tab, earlier month, search and status", () => {
    expect(parseSalesParams({ tab: "prices", month: "2026-10", q: "  anna   k ", status: "reversed" }, NOW)).toEqual({
      tab: "prices",
      month: "2026-10",
      q: "anna k",
      status: "reversed",
    });
  });
  it("falls back on an unknown tab or status, a malformed or future month", () => {
    const p = parseSalesParams({ tab: "admin", status: "paid_out", month: "2027-01" }, NOW);
    expect(p).toMatchObject({ tab: "orders", status: "all", month: "2026-12" });
    expect(parseSalesParams({ month: "2026-13" }, NOW).month).toBe("2026-12");
    expect(parseSalesParams({ month: "Dec" }, NOW).month).toBe("2026-12");
  });
  it("takes the first of repeated params and caps the search", () => {
    expect(parseSalesParams({ status: ["open", "paid"] }, NOW).status).toBe("open");
    expect(parseSalesParams({ q: "x".repeat(500) }, NOW).q).toHaveLength(BUYER_QUERY_MAX);
  });
});

describe("isSearching", () => {
  it("is true for a search or a status, false for neither", () => {
    expect(isSearching({ q: "anna", status: "all" })).toBe(true);
    expect(isSearching({ q: "", status: "open" })).toBe(true);
    expect(isSearching({ q: "", status: "all" })).toBe(false);
  });
});

describe("statusesIn", () => {
  it("groups the statuses as their pills do", () => {
    expect(statusesIn("paid")).toEqual(["paid", "partially_refunded"]);
    expect(statusesIn("open")).toEqual(["created", "pending"]);
    expect(statusesIn("reversed")).toEqual(["refunded", "charged_back"]);
    expect(statusesIn("closed")).toEqual(["failed", "cancelled"]);
  });
  it("puts every status in exactly one group", () => {
    const all = (["paid", "open", "reversed", "closed"] as const).flatMap(statusesIn);
    expect([...all].sort()).toEqual([...ORDER_STATUSES].sort());
  });
});

describe("salesHref", () => {
  it("leaves defaults out", () => {
    expect(salesHref({})).toBe("/studio/sales");
    expect(salesHref({ tab: "orders", status: "all", q: "" })).toBe("/studio/sales");
  });
  it("carries what is set", () => {
    expect(salesHref({ tab: "prices" })).toBe("/studio/sales?tab=prices");
    expect(salesHref({ month: "2026-11" })).toBe("/studio/sales?month=2026-11");
    expect(salesHref({ q: "a b@x.com", status: "open" })).toBe("/studio/sales?q=a+b%40x.com&status=open");
  });
});

describe("safeSearchTerm", () => {
  it("removes what would break a PostgREST or() filter", () => {
    expect(safeSearchTerm('a,b) or(c*"d\\')).toBe("a b or c d");
  });
  it("keeps an ordinary email or name as it is", () => {
    expect(safeSearchTerm("anna_k.1@mail.com")).toBe("anna_k.1@mail.com");
    expect(safeSearchTerm("Анна К")).toBe("Анна К");
  });
  it("is empty when nothing searchable is left", () => {
    expect(safeSearchTerm(" ,(*) ")).toBe("");
  });
});

describe("monthBounds", () => {
  it("is the month as a half-open UTC range", () => {
    expect(monthBounds("2026-12")).toEqual({ from: "2026-12-01T00:00:00.000Z", to: "2027-01-01T00:00:00.000Z" });
  });
  it("is null for an unreadable month", () => {
    expect(monthBounds("2026-00")).toBeNull();
  });
});

describe("attention cut-offs", () => {
  it("flags open orders older than 2 days", () => {
    expect(stuckCutoff(NOW)).toBe("2026-12-13T12:00:00.000Z");
  });
  it("counts chargebacks from the last 30 days", () => {
    expect(chargebackCutoff(NOW)).toBe("2026-11-15T12:00:00.000Z");
  });
});
