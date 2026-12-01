import { describe, expect, it } from "vitest";
import { daySeed, MAX_CHIPS, phraseChips, phraseRotation } from "./pool";
import type { CoursePhrase } from "./phrases";

const phrases = (...texts: string[]): CoursePhrase[] =>
  texts.map((text, i) => ({ position: i + 1, text, chipLabel: null }));

const courses = [
  { slug: "truck", phrases: phrases("No way!", "You bought a food truck?", "That's wild.") },
  { slug: "none", phrases: [] },
  { slug: "coffee", phrases: phrases("A flat white, please.", "To go.") },
  { slug: "trip", phrases: phrases("Is this seat taken?") },
];

describe("phraseRotation", () => {
  it("is empty for no courses and for courses without phrases", () => {
    expect(phraseRotation([], 1)).toEqual([]);
    expect(phraseRotation([{ slug: "none", phrases: [] }], 1)).toEqual([]);
  });

  it("holds every phrase exactly once and skips a course without phrases", () => {
    const order = phraseRotation(courses, 20_000);
    expect(order).toHaveLength(6);
    expect(new Set(order.map((p) => p.id)).size).toBe(6);
    expect(order.some((p) => p.courseSlug === "none")).toBe(false);
  });

  it("is the same for the same seed (the server's order is the browser's)", () => {
    expect(phraseRotation(courses, 20_424)).toEqual(phraseRotation(courses, 20_424));
  });

  it("changes with the seed for at least one of ten days (not a fixed order)", () => {
    const first = phraseRotation(courses, 0).map((p) => p.id).join();
    const others = Array.from({ length: 10 }, (_, d) => phraseRotation(courses, d + 1).map((p) => p.id).join());
    expect(others.some((o) => o !== first)).toBe(true);
  });

  it("never repeats a course back to back while another course has phrases left", () => {
    for (let seed = 0; seed < 50; seed++) {
      const order = phraseRotation(courses, seed);
      // 3 courses: the first 5 places hold at least one phrase of each other course
      // between two of the same course, so no two neighbours share a course there.
      for (let i = 1; i < 5; i++) expect(order[i].courseSlug).not.toBe(order[i - 1].courseSlug);
    }
  });

  it("keeps each course's authored order as a cycle", () => {
    for (let seed = 0; seed < 20; seed++) {
      const truck = phraseRotation(courses, seed).filter((p) => p.courseSlug === "truck").map((p) => p.text);
      const authored = ["No way!", "You bought a food truck?", "That's wild."];
      const start = authored.indexOf(truck[0]);
      expect(truck).toEqual([...authored.slice(start), ...authored.slice(0, start)]);
    }
  });

  it("uses the chip label when given, else the phrase", () => {
    const order = phraseRotation(
      [{ slug: "x", phrases: [{ position: 1, text: "No way! You bought a food truck?", chipLabel: "No way!" }, { position: 2, text: "Hi", chipLabel: null }] }],
      3,
    );
    expect(Object.fromEntries(order.map((p) => [p.text, p.chip]))).toEqual({
      "No way! You bought a food truck?": "No way!",
      Hi: "Hi",
    });
    expect(order.map((p) => p.id).sort()).toEqual(["x#1", "x#2"]);
  });
});

describe("phraseChips", () => {
  it("shows the whole pool when it is small", () => {
    const order = phraseRotation(courses, 5);
    expect(phraseChips(order)).toEqual(order);
  });

  it("shows the first MAX_CHIPS of the rotation when the pool is larger", () => {
    const many = [{ slug: "m", phrases: phrases("a", "b", "c", "d", "e") }, { slug: "n", phrases: phrases("f", "g", "h", "i", "j") }];
    const order = phraseRotation(many, 9);
    expect(order).toHaveLength(10);
    expect(phraseChips(order)).toEqual(order.slice(0, MAX_CHIPS));
    expect(MAX_CHIPS).toBe(8);
  });
});

describe("daySeed", () => {
  it("counts UTC days and is the same all day", () => {
    expect(daySeed(new Date("1970-01-02T00:00:00Z"))).toBe(1);
    expect(daySeed(new Date("2026-12-01T00:00:00Z"))).toBe(daySeed(new Date("2026-12-01T23:59:59Z")));
    expect(daySeed(new Date("2026-12-02T00:00:00Z")) - daySeed(new Date("2026-12-01T00:00:00Z"))).toBe(1);
  });
});
