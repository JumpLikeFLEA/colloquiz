import { describe, expect, it } from "vitest";
import { SOLD_PACKAGES, packageSlugs } from "./data";
import { packageTag, parsePracticeLevel, practicePath, practiceView } from "./practice";

describe("parsePracticeLevel / practicePath", () => {
  it("takes exactly a2 and b1, and round-trips", () => {
    expect(parsePracticeLevel("a2")).toBe("A2");
    expect(parsePracticeLevel("b1")).toBe("B1");
    expect(practicePath("A2")).toBe("/practice/a2");
    expect(practicePath("B1")).toBe("/practice/b1");
  });

  it("refuses anything else, an inherited key included", () => {
    for (const p of ["A2", "b2", "", "toString", "constructor", "a2/"]) expect(parsePracticeLevel(p)).toBeNull();
  });
});

describe("packageTag", () => {
  it("words the mockups' pill in both languages", () => {
    expect(packageTag("p1", "ru")).toBe("4 курса · A2");
    expect(packageTag("p2", "ru")).toBe("5 курсов · A2");
    expect(packageTag("p4", "en")).toBe("3 courses · B1");
    expect(packageTag("p6", "en")).toBe("4 courses · B1+");
  });
});

const ALL = new Set(SOLD_PACKAGES.flatMap(packageSlugs));
const done = (...pkgs: Parameters<typeof packageSlugs>[0][]) => new Set(pkgs.flatMap(packageSlugs));

describe("practiceView", () => {
  it("A2 with nothing done: the three A2 packages, each from its first course", () => {
    expect(practiceView("A2", ALL, new Set())).toEqual({
      level: "A2",
      heading: "many",
      cards: [
        { pkg: "p1", course: "no-way" },
        { pkg: "p2", course: "groundhog-day" },
        { pkg: "p3", course: "your-suitcase-flew-without-you" },
      ],
    });
  });

  it("leaves out a completed package", () => {
    expect(practiceView("A2", ALL, done("p1"))?.cards.map((c) => c.pkg)).toEqual(["p2", "p3"]);
  });

  it("one package left changes the heading", () => {
    expect(practiceView("A2", ALL, done("p1", "p2"))).toMatchObject({ heading: "one", cards: [{ pkg: "p3" }] });
  });

  it("nothing left at the level is null", () => {
    expect(practiceView("A2", ALL, done("p1", "p2", "p3"))).toBeNull();
  });

  it("B1 includes the B1+ package", () => {
    expect(practiceView("B1", ALL, new Set())?.cards.map((c) => c.pkg)).toEqual(["p4", "p5", "p6"]);
  });

  it("a card opens the first live course not yet complete", () => {
    const live = new Set([...ALL].filter((s) => s !== "your-suitcase-flew-without-you"));
    const view = practiceView("A2", live, new Set(["one-star"]));
    expect(view?.cards.find((c) => c.pkg === "p3")).toEqual({ pkg: "p3", course: "the-key-is-under-the-mat" });
  });

  it("a package with no live course has no card", () => {
    const live = new Set([...ALL].filter((s) => !packageSlugs("p2").includes(s)));
    expect(practiceView("A2", live, new Set())?.cards.map((c) => c.pkg)).toEqual(["p1", "p3"]);
  });
});
