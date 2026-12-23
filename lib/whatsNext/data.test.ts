import { describe, expect, it } from "vitest";
import { LESSON_SLUG_RE } from "../lessonSlug";
import { PACKAGES } from "../onboarding/routes";
import {
  AFTER_PACKAGE,
  OTHER_DIRECTION,
  OUTSIDE,
  OUTSIDE_OTHER_DIRECTION,
  PRACTICE_LEVEL,
  SOLD_PACKAGES,
  packageOf,
  packageSlugs,
} from "./data";

// Transcribed from the spec's package sections (Floyd_тексты_финального_экрана_курсов.md, 2026-12-23).
const SPEC_CYCLES = {
  p1: ["no-way", "fine-thanks-and-you", "whats-the-word", "talking-about-nothing"],
  p2: ["groundhog-day", "groundhog-day-2", "what-happened-last-night", "where-were-you-at-9-p-m", "new-year-new-me"],
  p3: ["your-suitcase-flew-without-you", "one-star", "the-key-is-under-the-mat", "sauce-on-the-side", "just-smile-and-wave"],
  p4: ["tricky-pairs", "drama-queen", "conspiracy-theory"],
  p5: ["never-have-i-ever", "how-long-have-you-been-seventeen", "zombie-apocalypse-plan", "how-to-gossip-in-english"],
  p6: ["houston-we-have-a-problem", "pineapple-on-pizza", "explain-your-job-to-grandma", "dont-be-like-a-gta-6-npc"],
} as const;

describe("whatsNext data", () => {
  it.each(SOLD_PACKAGES)("%s is the spec's cycle, in the spec's order", (pkg) => {
    expect(packageSlugs(pkg)).toEqual(SPEC_CYCLES[pkg]);
  });

  it("every other-direction link names a course in another package", () => {
    for (const pkg of SOLD_PACKAGES) {
      const target = OTHER_DIRECTION[pkg];
      expect(packageOf(target), pkg).not.toBeNull();
      expect(packageOf(target), pkg).not.toBe(pkg);
    }
    expect(packageOf(OUTSIDE_OTHER_DIRECTION)).toBe("p4");
  });

  it("after a package the spec names a B1 package or songs, never the package itself", () => {
    for (const pkg of SOLD_PACKAGES) {
      const next = AFTER_PACKAGE[pkg];
      expect(next).not.toBe(pkg);
      if (next !== "songs") expect(PRACTICE_LEVEL[next]).toBe("B1");
    }
  });

  it("courses outside the packages are in no package, and their course targets are outside too", () => {
    for (const [slug, target] of Object.entries(OUTSIDE)) {
      expect(slug).toMatch(LESSON_SLUG_RE);
      expect(packageOf(slug), slug).toBeNull();
      if (target.kind === "course") expect(OUTSIDE[target.slug], slug).toBeDefined();
    }
    for (const c of PACKAGES.songs.courses) expect(OUTSIDE[c.slug]).toEqual({ kind: "songs" });
  });
});
