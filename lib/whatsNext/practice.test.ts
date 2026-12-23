import { describe, expect, it } from "vitest";
import { SOLD_PACKAGES, packageSlugs } from "./data";
import { practiceView } from "./practice";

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
