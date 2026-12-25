import { describe, expect, it } from "vitest";
import { fix, own, word } from "../notebook/fixtures";
import { PREVIEW_FIXES, PREVIEW_WORDS, previewFrom } from "./preview";

const at = (day: number) => `2026-11-${String(day).padStart(2, "0")}T10:00:00+00:00`;

describe("previewFrom", () => {
  it("keeps the 3 newest fixes and the 4 newest words, newest first", () => {
    const fixes = [3, 9, 1, 7, 5].map((d) => fix({ id: `f${d}`, createdAt: at(d) }));
    const words = [2, 8, 4, 6, 1, 10].map((d) => word(`w${d}`, { id: `w${d}`, createdAt: at(d) }));
    const p = previewFrom(words, [own("a note", { createdAt: at(20) }), ...fixes]);
    expect(PREVIEW_FIXES).toBe(3);
    expect(PREVIEW_WORDS).toBe(4);
    expect(p.fixes.map((f) => f.id)).toEqual(["f9", "f7", "f5"]);
    expect(p.words.map((w) => w.id)).toEqual(["w10", "w8", "w6", "w4"]);
  });

  it("returns fewer when there are fewer, and never an own note as a fix", () => {
    const p = previewFrom([word("one", { id: "w1" })], [own("x"), fix({ id: "f1" })]);
    expect(p.fixes.map((f) => f.id)).toEqual(["f1"]);
    expect(p.words.map((w) => w.id)).toEqual(["w1"]);
    expect(previewFrom([], [])).toEqual({ words: [], fixes: [] });
  });
});
