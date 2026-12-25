import { describe, expect, it } from "vitest";
import { courseStatus, lessonNumber, mainCourseId, myCourses, pickMain, segments, startHref, type MyCourseInput } from "./home";

type Opts = {
  id: string;
  done?: number;
  total?: number;
  continueAt?: number | null;
  opened?: string | null;
  granted?: boolean;
  enrolled?: boolean;
  closedFrom?: number;
};

/** A course of `total` lessons l1..lN, the first `done` complete; `continueAt` is a 1-based lesson. */
function course({ id, done = 0, total = 5, continueAt = null, opened = null, granted = false, enrolled = false, closedFrom }: Opts): MyCourseInput {
  const lessons = Array.from({ length: total }, (_, i) => ({ slug: `l${i + 1}`, complete: i < done, open: closedFrom === undefined || i + 1 < closedFrom }));
  return {
    course: { id, slug: id },
    granted,
    enrolments: enrolled ? [{ runId: "r" }] : [],
    progress: { attempted: done, total },
    continueLesson: continueAt === null ? null : { slug: `l${continueAt}` },
    lastOpenedAt: opened,
    lessons,
  };
}

const ids = (cs: readonly MyCourseInput[]) => cs.map((c) => c.course.id);

describe("pickMain", () => {
  it("is New when the home lists no course", () => {
    expect(pickMain([])).toEqual({ kind: "new" });
  });

  it("continues a free lesson for a learner with nothing purchased", () => {
    const free = course({ id: "free", done: 1, total: 6, continueAt: 2, opened: "2026-12-20T10:00:00Z" });
    const main = pickMain([free]);
    expect(main).toEqual({ kind: "continue", card: free, lessonNumber: 2 });
  });

  it("picks the in-progress course opened most recently of two", () => {
    const older = course({ id: "older", done: 1, continueAt: 2, opened: "2026-12-10T10:00:00Z" });
    const newer = course({ id: "newer", done: 2, continueAt: 3, opened: "2026-12-20T10:00:00Z" });
    const main = pickMain([older, newer]);
    expect(main.kind).toBe("continue");
    expect(mainCourseId(main)).toBe("newer");
  });

  it("ranks a never-opened in-progress course last, in the home's order", () => {
    const a = course({ id: "a", done: 1, continueAt: 2 });
    const b = course({ id: "b", done: 1, continueAt: 2 });
    const c = course({ id: "c", done: 1, continueAt: 2, opened: "2026-01-01T00:00:00Z" });
    expect(mainCourseId(pickMain([a, b, c]))).toBe("c");
    expect(mainCourseId(pickMain([a, b]))).toBe("a");
  });

  it("lets a finished course, though opened last, give way to the next in progress", () => {
    const finished = course({ id: "finished", done: 5, total: 5, continueAt: 5, opened: "2026-12-24T10:00:00Z" });
    const going = course({ id: "going", done: 1, continueAt: 2, opened: "2026-12-01T10:00:00Z" });
    expect(mainCourseId(pickMain([finished, going]))).toBe("going");
  });

  it("starts the first purchased course not started when nothing is in progress", () => {
    const finished = course({ id: "finished", done: 3, total: 3, continueAt: 3, granted: true });
    const bought = course({ id: "bought", granted: true });
    const enrolled = course({ id: "enrolled", enrolled: true });
    const main = pickMain([finished, bought, enrolled]);
    expect(main).toEqual({ kind: "start", card: bought, href: "/courses/bought/l1" });
  });

  it("does not offer a course that is not purchased as Start", () => {
    const visited = course({ id: "visited" });
    expect(pickMain([visited])).toEqual({ kind: "choose" });
  });

  it("is Choose when every course is finished", () => {
    const a = course({ id: "a", done: 3, total: 3, continueAt: 3, granted: true });
    const b = course({ id: "b", done: 2, total: 2, continueAt: 1 });
    expect(pickMain([a, b])).toEqual({ kind: "choose" });
  });
});

describe("startHref", () => {
  it("opens the first lesson the learner can open, else the course page", () => {
    expect(startHref(course({ id: "c", granted: true, total: 3, closedFrom: 1 }))).toBe("/courses/c");
    const firstClosed = course({ id: "c", granted: true, total: 3 });
    const lessons = firstClosed.lessons.map((l, i) => ({ ...l, open: i === 2 }));
    expect(startHref({ ...firstClosed, lessons })).toBe("/courses/c/l3");
  });
});

describe("myCourses", () => {
  const going1 = course({ id: "going-old", done: 1, continueAt: 2, opened: "2026-12-01T00:00:00Z" });
  const going2 = course({ id: "going-new", done: 2, continueAt: 3, opened: "2026-12-20T00:00:00Z" });
  const bought = course({ id: "bought", granted: true });
  const visited = course({ id: "visited" });
  const done = course({ id: "done", done: 5, total: 5, continueAt: 5, opened: "2026-12-24T00:00:00Z" });

  it("orders in progress by latest open, then purchased not started, then finished", () => {
    expect(ids(myCourses([done, bought, going1, visited, going2], null))).toEqual(["going-new", "going-old", "bought", "visited", "done"]);
  });

  it("leaves out the main block's course", () => {
    const all = [done, bought, going1, going2];
    const main = pickMain(all);
    expect(mainCourseId(main)).toBe("going-new");
    expect(ids(myCourses(all, mainCourseId(main)))).toEqual(["going-old", "bought", "done"]);
  });

  it("is empty when the main course is the only one, and with no course", () => {
    expect(myCourses([going1], "going-old")).toEqual([]);
    expect(myCourses([], null)).toEqual([]);
  });
});

describe("courseStatus, lessonNumber and segments", () => {
  it("reads in progress, not started and finished", () => {
    expect(courseStatus(course({ id: "a", done: 1, continueAt: 2 }))).toBe("in_progress");
    expect(courseStatus(course({ id: "b", granted: true }))).toBe("not_started");
    expect(courseStatus(course({ id: "c", done: 5, total: 5, continueAt: 5 }))).toBe("finished");
    // Lessons complete but nothing left the learner can open: still progress, not "Not started".
    expect(courseStatus(course({ id: "d", done: 1, total: 5, closedFrom: 2 }))).toBe("in_progress");
  });

  it("numbers the Continue lesson by its place in the course", () => {
    expect(lessonNumber(course({ id: "a", done: 2, total: 6, continueAt: 3 }))).toBe(3);
    expect(lessonNumber(course({ id: "b", done: 1, total: 5, closedFrom: 2 }))).toBe(2);
  });

  it("draws 2 complete lessons, then the current one, then 3 others", () => {
    expect(segments(course({ id: "a", done: 2, total: 6, continueAt: 3 }))).toEqual(["done", "done", "current", "todo", "todo", "todo"]);
  });

  it("marks the Continue lesson current even when it is complete", () => {
    expect(segments(course({ id: "a", done: 1, total: 3, continueAt: 1 }))).toEqual(["current", "todo", "todo"]);
  });
});
