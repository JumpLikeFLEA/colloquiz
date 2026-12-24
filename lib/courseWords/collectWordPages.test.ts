import { describe, expect, it } from "vitest";
import { collectWordPages } from "./collectWordPages";
import type { StudioWord } from "./studioWords";

const w = (id: string): StudioWord => ({
  id,
  phrase: `phrase ${id}`,
  translation: null,
  note: null,
  meaning: null,
  example: null,
  checked: false,
  updated_at: "2026-12-24T10:00:00Z",
});

const page = (pages: number, ids: string[]) => ({
  ok: true,
  rows: ids.map(w),
  page: 1,
  pages,
  page_size: 50,
  matching: 0,
  counts: { all: 0, missing: 0, unchecked: 0 },
  can_write: true,
});

/** A fetcher over fixed answers, recording which pages were asked for and the most in flight. */
function fetcher(answers: Record<number, unknown | (() => Promise<unknown>)>) {
  const asked: number[] = [];
  let inFlight = 0;
  let maxInFlight = 0;
  const fetchPage = async (n: number) => {
    asked.push(n);
    inFlight++;
    maxInFlight = Math.max(maxInFlight, inFlight);
    try {
      await new Promise((r) => setTimeout(r, 1));
      const a = answers[n];
      return typeof a === "function" ? await (a as () => Promise<unknown>)() : a;
    } finally {
      inFlight--;
    }
  };
  return { fetchPage, asked, maxInFlight: () => maxInFlight };
}

describe("collectWordPages", () => {
  it("one page: its rows, and no second call", async () => {
    const f = fetcher({ 1: page(1, ["a", "b"]) });
    expect(await collectWordPages(f.fetchPage)).toEqual({ ok: true, rows: [w("a"), w("b")] });
    expect(f.asked).toEqual([1]);
  });

  it("three pages: every row, in page order", async () => {
    const f = fetcher({ 1: page(3, ["a", "b"]), 2: page(3, ["c", "d"]), 3: page(3, ["e"]) });
    const out = await collectWordPages(f.fetchPage);
    expect(out).toEqual({ ok: true, rows: ["a", "b", "c", "d", "e"].map(w) });
    expect([...f.asked].sort()).toEqual([1, 2, 3]);
  });

  it("keeps page order when a later page answers first", async () => {
    const slow = () => new Promise((r) => setTimeout(() => r(page(3, ["c"])), 20));
    const f = fetcher({ 1: page(3, ["a"]), 2: slow, 3: page(3, ["e"]) });
    expect(await collectWordPages(f.fetchPage)).toEqual({ ok: true, rows: ["a", "c", "e"].map(w) });
  });

  it("has at most four pages in flight", async () => {
    const answers: Record<number, unknown> = {};
    for (let n = 1; n <= 12; n++) answers[n] = page(12, [`w${n}`]);
    const f = fetcher(answers);
    const out = await collectWordPages(f.fetchPage);
    expect(out.ok && out.rows.length).toBe(12);
    expect(f.maxInFlight()).toBe(4);
  });

  it("relays a refusal on page 1 and asks for nothing more", async () => {
    const f = fetcher({ 1: { ok: false, error: "forbidden" } });
    expect(await collectWordPages(f.fetchPage)).toEqual({ ok: false, error: "forbidden" });
    expect(f.asked).toEqual([1]);
  });

  it("a failure on page 2 is a failure, never a partial list", async () => {
    const f = fetcher({ 1: page(3, ["a"]), 2: null, 3: page(3, ["c"]) });
    expect(await collectWordPages(f.fetchPage)).toEqual({ ok: false, error: null });
  });

  it("a thrown fetch, a reply that is not a page, or a refusal on a later page fails the whole read", async () => {
    const thrown = fetcher({ 1: page(2, ["a"]), 2: () => Promise.reject(new Error("network")) });
    expect(await collectWordPages(thrown.fetchPage)).toEqual({ ok: false, error: null });
    const shapeless = fetcher({ 1: page(2, ["a"]), 2: { ok: true, rows: "x", pages: 2 } });
    expect(await collectWordPages(shapeless.fetchPage)).toEqual({ ok: false, error: null });
    const refused = fetcher({ 1: page(2, ["a"]), 2: { ok: false, error: "forbidden" } });
    expect(await collectWordPages(refused.fetchPage)).toEqual({ ok: false, error: "forbidden" });
    const firstBroken = fetcher({ 1: { ok: true, rows: [], pages: 0 } });
    expect(await collectWordPages(firstBroken.fetchPage)).toEqual({ ok: false, error: null });
  });

  it("a word seen on two pages (the list shifted between reads) appears once, where first seen", async () => {
    const f = fetcher({ 1: page(2, ["a", "b"]), 2: page(2, ["b", "c"]) });
    expect(await collectWordPages(f.fetchPage)).toEqual({ ok: true, rows: ["a", "b", "c"].map(w) });
  });
});
