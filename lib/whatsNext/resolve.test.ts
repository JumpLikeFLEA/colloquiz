import { describe, expect, it } from "vitest";
import { OUTSIDE, SOLD_PACKAGES, packageSlugs } from "./data";
import { resolveWhatsNext, type LearnerState } from "./resolve";

const ALL = new Set([...SOLD_PACKAGES.flatMap(packageSlugs), ...Object.keys(OUTSIDE)]);
const p = (pkg: Parameters<typeof packageSlugs>[0]) => packageSlugs(pkg);

function state(over: Partial<{ completed: string[]; live: Iterable<string>; fullAccess: string[] }> = {}): LearnerState {
  return {
    completed: new Set(over.completed ?? []),
    live: new Set(over.live ?? ALL),
    fullAccess: new Set(over.fullAccess ?? []),
  };
}

describe("after a course in a package", () => {
  it("offers the spec's next course, the other direction, and counts the finished course as done", () => {
    expect(resolveWhatsNext("no-way", state())).toEqual({
      kind: "course",
      finished: "no-way",
      pkg: "p1",
      target: "fine-thanks-and-you",
      ownsPackage: false,
      otherDirection: "groundhog-day",
    });
  });

  it("wraps round the cycle: the last course leads to the first", () => {
    expect(resolveWhatsNext("talking-about-nothing", state())).toMatchObject({ kind: "course", target: "no-way" });
  });

  it("skips a course already complete", () => {
    const r = resolveWhatsNext("no-way", state({ completed: ["fine-thanks-and-you"] }));
    expect(r).toMatchObject({ kind: "course", target: "whats-the-word" });
  });

  it("skips a course that is not live, wrapping past it", () => {
    const live = [...ALL].filter((s) => s !== "your-suitcase-flew-without-you" && s !== "one-star");
    const r = resolveWhatsNext("just-smile-and-wave", state({ live, completed: ["the-key-is-under-the-mat"] }));
    expect(r).toMatchObject({ kind: "course", pkg: "p3", target: "sauce-on-the-side" });
  });

  it("a learner with full access to every live course owns the package: no other direction", () => {
    const r = resolveWhatsNext("no-way", state({ fullAccess: p("p1") }));
    expect(r).toMatchObject({ kind: "course", ownsPackage: true, otherDirection: null });
  });

  it("full access to some courses is not owning the package", () => {
    const r = resolveWhatsNext("no-way", state({ fullAccess: ["no-way", "fine-thanks-and-you"] }));
    expect(r).toMatchObject({ ownsPackage: false, otherDirection: "groundhog-day" });
  });

  it("a course that is not live does not count against owning the package", () => {
    const live = [...ALL].filter((s) => s !== "talking-about-nothing");
    const r = resolveWhatsNext("no-way", state({ live, fullAccess: ["no-way", "fine-thanks-and-you", "whats-the-word"] }));
    expect(r).toMatchObject({ ownsPackage: true });
  });

  it("hides the other direction when its course is not live", () => {
    const live = [...ALL].filter((s) => s !== "groundhog-day");
    expect(resolveWhatsNext("no-way", state({ live }))).toMatchObject({ otherDirection: null });
  });
});

describe("after the whole package", () => {
  it("A2 to the B1 package the spec names, with the practice link while an A2 package is left", () => {
    const r = resolveWhatsNext("talking-about-nothing", state({ completed: p("p1") }));
    expect(r).toEqual({
      kind: "package",
      finished: "talking-about-nothing",
      pkg: "p1",
      courses: p("p1"),
      target: { kind: "package", pkg: "p4", course: "tricky-pairs", named: true },
      practice: "A2",
    });
  });

  it("counts only live courses: a package complete in what can be played", () => {
    const live = [...ALL].filter((s) => s !== "your-suitcase-flew-without-you" && s !== "one-star");
    const r = resolveWhatsNext("sauce-on-the-side", state({ live, completed: ["the-key-is-under-the-mat", "just-smile-and-wave"] }));
    expect(r).toMatchObject({ kind: "package", pkg: "p3", courses: ["the-key-is-under-the-mat", "sauce-on-the-side", "just-smile-and-wave"] });
  });

  it("the target is the named package's first live course not yet complete", () => {
    const r = resolveWhatsNext("no-way", state({ completed: [...p("p1"), "tricky-pairs"] }));
    expect(r).toMatchObject({ target: { kind: "package", pkg: "p4", course: "drama-queen", named: true } });
  });

  it("falls back to the next unfinished B1 package when the named one is complete", () => {
    const r = resolveWhatsNext("no-way", state({ completed: [...p("p1"), ...p("p4")] }));
    expect(r).toMatchObject({ target: { kind: "package", pkg: "p5", course: "never-have-i-ever", named: false } });
  });

  it("skips a package with no live course", () => {
    const live = [...ALL].filter((s) => !p("p5").includes(s));
    const r = resolveWhatsNext("tricky-pairs", state({ live, completed: p("p4") }));
    expect(r).toMatchObject({ target: { kind: "package", pkg: "p6", named: false } });
  });

  it("leads to songs when every B1 package is complete", () => {
    const r = resolveWhatsNext("no-way", state({ completed: [...p("p1"), ...p("p4"), ...p("p5"), ...p("p6")] }));
    expect(r).toMatchObject({ target: { kind: "songs" } });
  });

  it("English for Work always leads to songs", () => {
    const r = resolveWhatsNext("houston-we-have-a-problem", state({ completed: p("p6") }));
    expect(r).toMatchObject({ kind: "package", pkg: "p6", target: { kind: "songs" }, practice: "B1" });
  });

  it("B1 after B1: Sound More Natural to B1 Grammar, and back", () => {
    expect(resolveWhatsNext("tricky-pairs", state({ completed: p("p4") }))).toMatchObject({
      target: { kind: "package", pkg: "p5", named: true },
    });
    expect(resolveWhatsNext("never-have-i-ever", state({ completed: p("p5") }))).toMatchObject({
      target: { kind: "package", pkg: "p4", named: true },
    });
  });

  it("no practice link once every package of the level is complete", () => {
    const r = resolveWhatsNext("no-way", state({ completed: [...p("p1"), ...p("p2"), ...p("p3")] }));
    expect(r).toMatchObject({ kind: "package", practice: null });
  });
});

describe("outside the packages", () => {
  it("a song course leads to the songs catalogue, with the package link", () => {
    expect(resolveWhatsNext("songs-enjoy-the-silence", state())).toEqual({
      kind: "outside",
      finished: "songs-enjoy-the-silence",
      target: { kind: "songs" },
      otherDirection: "tricky-pairs",
    });
    expect(resolveWhatsNext("shine-on", state())).toMatchObject({ target: { kind: "songs" } });
  });

  it("the two film courses lead to each other while the other is live and not complete", () => {
    expect(resolveWhatsNext("being-human-is-hard", state())).toMatchObject({
      target: { kind: "course", slug: "can-men-and-women-be-friends" },
    });
    expect(resolveWhatsNext("being-human-is-hard", state({ completed: ["can-men-and-women-be-friends"] }))).toMatchObject({
      target: { kind: "songs" },
    });
    const live = [...ALL].filter((s) => s !== "being-human-is-hard");
    expect(resolveWhatsNext("can-men-and-women-be-friends", state({ live }))).toMatchObject({ target: { kind: "songs" } });
  });

  it("no package link when Tricky Pairs is not live", () => {
    const live = [...ALL].filter((s) => s !== "tricky-pairs");
    expect(resolveWhatsNext("shine-on", state({ live }))).toMatchObject({ otherDirection: null });
  });
});

it("a course the spec does not list gets none", () => {
  expect(resolveWhatsNext("present-perfect", state())).toEqual({ kind: "none", finished: "present-perfect" });
});
