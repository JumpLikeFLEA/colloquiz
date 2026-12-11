import { describe, expect, it } from "vitest";
import { previewNav, type PreviewCourse } from "./lessonPreviewNav";

const course: PreviewCourse = {
  title: "Future Imperfect",
  lessons: [
    { slug: "one", title: "One", ordinal: 1, itemCount: 3, audioCount: 0, state: "open" },
    { slug: "three", title: "Three", ordinal: 3, itemCount: 4, audioCount: 0, state: "needs_sign_in" },
    { slug: "four", title: "Four", ordinal: 4, itemCount: 2, audioCount: 0, state: "needs_entitlement" },
  ],
  versionIds: { one: "v1", three: "v3", four: "v4" },
};
const next = { slug: "next-course", title: "Next course" };

describe("previewNav", () => {
  it("places a published lesson where it is and shows the previewed title and count", () => {
    const nav = previewNav(course, { slug: "three", title: "Three (edited)", ordinal: 3, itemCount: 7, audioCount: 0 }, next);
    expect(nav.position).toEqual({ index: 2, total: 3 });
    expect(nav.nextLesson).toEqual({ slug: "four", title: "Four" });
    expect(nav.course?.lessons.map((l) => [l.slug, l.title, l.itemCount, l.state, l.versionId])).toEqual([
      ["one", "One", 3, "open", "v1"],
      ["three", "Three (edited)", 7, "needs_sign_in", "v3"],
      ["four", "Four", 2, "needs_entitlement", "v4"],
    ]);
    expect(nav.course?.lessonSlug).toBe("three");
    expect(nav.course?.attempts).toBeNull();
    expect(nav.course?.nextCourse).toEqual(next);
  });

  it("splices a draft lesson in by ordinal, open and with no version", () => {
    const nav = previewNav(course, { slug: "two", title: "Two", ordinal: 2, itemCount: 5, audioCount: 0 }, null);
    expect(nav.position).toEqual({ index: 2, total: 4 });
    expect(nav.nextLesson).toEqual({ slug: "three", title: "Three" });
    expect(nav.course?.lessons.map((l) => l.slug)).toEqual(["one", "two", "three", "four"]);
    expect(nav.course?.lessons[1]).toEqual({ slug: "two", title: "Two", state: "open", versionId: null, itemCount: 5, audioCount: 0 });
  });

  it("breaks an ordinal tie by slug, and appends a lesson that sorts last", () => {
    expect(previewNav(course, { slug: "a-three", title: "A", ordinal: 3, itemCount: 1, audioCount: 0 }, null).position).toEqual({ index: 2, total: 4 });
    const last = previewNav(course, { slug: "nine", title: "Nine", ordinal: 9, itemCount: 1, audioCount: 0 }, null);
    expect(last.position).toEqual({ index: 4, total: 4 });
    expect(last.nextLesson).toBeNull();
  });

  it("gives a draft course no position and no course context", () => {
    expect(previewNav(null, { slug: "one", title: "One", ordinal: 1, itemCount: 3, audioCount: 0 }, next)).toEqual({
      position: null,
      nextLesson: null,
      course: undefined,
    });
  });

  it("places the only lesson of a course with no published lessons as 1 of 1", () => {
    const nav = previewNav({ ...course, lessons: [], versionIds: {} }, { slug: "one", title: "One", ordinal: 1, itemCount: 3, audioCount: 0 }, null);
    expect(nav.position).toEqual({ index: 1, total: 1 });
    expect(nav.course?.lessons).toHaveLength(1);
  });
});
