import { describe, expect, it } from "vitest";
import { studioTrail } from "./crumbs";

const titles = { course: "Future Imperfect", lesson: "Will vs going to" };

describe("studioTrail (docs/decisions/0259)", () => {
  it("names the inbox and every section root as the current page", () => {
    expect(studioTrail([])).toEqual([{ label: "Inbox" }]);
    expect(studioTrail(["courses"])).toEqual([{ label: "Courses" }]);
    expect(studioTrail(["learners"])).toEqual([{ label: "Learners" }]);
    expect(studioTrail(["topics"])).toEqual([{ label: "Topics" }]);
    expect(studioTrail(["writing"])).toEqual([{ label: "Reviews" }]);
    expect(studioTrail(["writing-checks"])).toEqual([{ label: "Reviews" }]);
  });

  it("gives a deeper section page a link back to its section", () => {
    expect(studioTrail(["learners", "u1"])).toEqual([{ label: "Learners", href: "/studio/learners" }]);
    expect(studioTrail(["voice", "s1"])).toEqual([{ label: "Reviews", href: "/studio/voice" }]);
    expect(studioTrail(["writing-checks", "k1"])).toEqual([{ label: "Reviews", href: "/studio/writing-checks" }]);
  });

  it("puts imports under Courses", () => {
    expect(studioTrail(["imports"])).toEqual([{ label: "Courses", href: "/studio/courses" }, { label: "Imports" }]);
    expect(studioTrail(["imports", "new"])).toEqual([
      { label: "Courses", href: "/studio/courses" },
      { label: "Imports", href: "/studio/imports" },
      { label: "New import" },
    ]);
    expect(studioTrail(["imports", "i1"])).toEqual([
      { label: "Courses", href: "/studio/courses" },
      { label: "Imports", href: "/studio/imports" },
    ]);
  });

  it("walks a course, its lesson and the lesson's preview", () => {
    expect(studioTrail(["courses", "c1"], titles)).toEqual([
      { label: "Courses", href: "/studio/courses" },
      { label: "Future Imperfect" },
    ]);
    expect(studioTrail(["courses", "c1", "lessons", "l1"], titles)).toEqual([
      { label: "Courses", href: "/studio/courses" },
      { label: "Future Imperfect", href: "/studio/courses/c1" },
      { label: "Will vs going to" },
    ]);
    expect(studioTrail(["courses", "c1", "lessons", "l1", "preview"], titles)).toEqual([
      { label: "Courses", href: "/studio/courses" },
      { label: "Future Imperfect", href: "/studio/courses/c1" },
      { label: "Will vs going to", href: "/studio/courses/c1/lessons/l1" },
      { label: "Preview" },
    ]);
    expect(studioTrail(["courses", "c1", "lessons", "l1", "visitor"], titles).at(-1)).toEqual({ label: "Visitor view" });
  });

  it("names a course's runs and stats pages", () => {
    expect(studioTrail(["courses", "c1", "runs"], titles).at(-1)).toEqual({ label: "Runs and calls" });
    expect(studioTrail(["courses", "c1", "stats"], titles).at(-1)).toEqual({ label: "Stats" });
  });

  it("falls back to Course and Lesson when a title could not be read", () => {
    expect(studioTrail(["courses", "c1", "lessons", "l1"], { course: null })).toEqual([
      { label: "Courses", href: "/studio/courses" },
      { label: "Course", href: "/studio/courses/c1" },
      { label: "Lesson" },
    ]);
  });

  it("ends in a link on an unknown course sub-page and says Studio for an unknown section", () => {
    expect(studioTrail(["courses", "c1", "something"], titles).at(-1)).toEqual({
      label: "Future Imperfect",
      href: "/studio/courses/c1",
    });
    expect(studioTrail(["nowhere"])).toEqual([{ label: "Studio" }]);
  });
});
