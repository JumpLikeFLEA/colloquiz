import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fix, lesson, own, summary, take } from "./fixtures";
import { chosenCourse, notebookView, type NotebookInput } from "./notebookView";
import { rowSource } from "./source";
import type { VocabWord } from "./vocabulary";

const day = (d: number) => `2026-11-${String(d).padStart(2, "0")}T10:00:00+00:00`;
const empty: NotebookInput = {
  entries: [],
  summaries: [],
  takes: [],
  completion: [],
  courses: [],
  lessons: [],
  vocabAll: { total: 0, courses: [] },
  vocabPage: null,
  laterPage: false,
  tab: undefined,
  course: undefined,
};

const word = (id: string, courseId: string | null): VocabWord => ({
  id,
  phrase: `phrase ${id}`,
  translation: null,
  translationSource: null,
  note: null,
  context: null,
  origin: "typed",
  courseId,
  courseTitle: courseId ? `Title ${courseId} (then)` : null,
  lessonId: null,
  lessonTitle: null,
  fitsRule: true,
  meaning: null,
  example: null,
  box: 0,
  audioKey: null,
  createdAt: day(9),
});

/** c1: two fixes. c2: Vocabulary only (3 words). One word with no course. An own note (not shown). */
const full: NotebookInput = {
  ...empty,
  entries: [
    fix({ createdAt: day(2) }),
    fix({ createdAt: day(3), correction: "I go" }),
    own("c", { courseId: "c3", courseTitle: "Course three (then)", createdAt: day(5) }),
  ],
  summaries: [summary()],
  takes: [take(), take({ id: "t2" })],
  courses: [
    { id: "c1", slug: "one", title: "Course one" },
    { id: "c2", slug: "two", title: "Course two" },
  ],
  lessons: [lesson({ slug: "first", title: "Lesson one" })],
  vocabAll: { total: 4, courses: [{ courseId: "c2", title: "Course two (then)", count: 3 }] },
  vocabPage: { words: [word("w1", "c2"), word("w2", null)], next: null },
};

describe("tabs and the course filter", () => {
  it("All courses: counts per part, one chip per course with a fix or a word, own notes ignored", () => {
    const v = notebookView(full);
    expect(v.tab).toBe("vocabulary");
    expect(v.courseId).toBeNull();
    expect(v.counts).toEqual({ fixes: 2, vocabulary: 4 });
    expect(v.words.map((w) => w.id)).toEqual(["w1", "w2"]);
    expect(v.chips).toEqual([
      { courseId: "c1", title: "Course one" },
      { courseId: "c2", title: "Course two" },
    ]);
  });

  it("a course: the fixes filtered here, Vocabulary's count from SQL's courses", () => {
    expect(notebookView({ ...full, course: "c1", tab: "fixes" }).counts).toEqual({ fixes: 2, vocabulary: 0 });
    expect(notebookView({ ...full, course: "c2" }).counts).toEqual({ fixes: 0, vocabulary: 3 });
  });

  it("a course with no chip is All courses; an own note's course gives no chip", () => {
    for (const course of ["c3", "c9", "", null, ["c1"], undefined]) {
      expect(notebookView({ ...full, course }).courseId).toBeNull();
    }
  });

  it("chosenCourse decides on the ids, as the view does", () => {
    for (const course of ["c1", "c2", "c3", "c9", undefined]) {
      expect(chosenCourse(full.entries, full.vocabAll.courses, course)).toBe(notebookView({ ...full, course }).courseId);
    }
  });

  it("Fixes shows no words and no page", () => {
    const v = notebookView({ ...full, tab: "fixes", laterPage: true });
    expect([v.words, v.next, v.laterPage]).toEqual([[], null, false]);
    expect(v.fixes).toHaveLength(2);
  });

  it("carries the next cursor and whether this is a later page", () => {
    const next = { createdAt: day(1), id: "w9" };
    const v = notebookView({ ...full, vocabPage: { words: [word("w3", "c2")], next }, laterPage: true });
    expect([v.next, v.laterPage]).toEqual([next, true]);
  });
});

describe("the record", () => {
  const completion = [
    { courseId: "c1", lessonSlug: "one", complete: true },
    { courseId: "c1", lessonSlug: "two", complete: false },
    // The same slug in another course, which nothing readable lists: still counted.
    { courseId: "c9", lessonSlug: "one", complete: true },
    { courseId: "c9", lessonSlug: "one", complete: true },
  ];

  it("is exactly three numbers, words saved over every course, and no filter changes them", () => {
    const want = { lessonsCompleted: 2, recordingsSent: 2, wordsSaved: 4 };
    expect(notebookView({ ...full, completion }).record).toEqual(want);
    expect(notebookView({ ...full, completion, course: "c2", tab: "fixes" }).record).toEqual(want);
  });

  it("a purged take and a take with no analysis still count as sent", () => {
    const takes = [take({ objectName: null }), take({ id: "t2" })];
    expect(notebookView({ ...empty, takes }).record.recordingsSent).toBe(2);
  });
});

describe("empty states", () => {
  it("the whole notebook, on both parts; completed lessons and own notes alone put nothing in it", () => {
    for (const tab of ["fixes", "vocabulary"]) expect(notebookView({ ...empty, tab }).empty).toBe("notebook");
    const completion = [{ courseId: "c1", lessonSlug: "one", complete: true }];
    expect(notebookView({ ...empty, completion, entries: [own("x")] }).empty).toBe("notebook");
  });

  it("anything at all ends the whole-notebook state", () => {
    expect(notebookView({ ...empty, takes: [take()] }).empty).toBe("tab");
    expect(notebookView({ ...empty, summaries: [summary()] }).empty).toBe("tab");
    expect(notebookView({ ...empty, entries: [fix()], tab: "vocabulary" }).empty).toBe("tab");
    expect(notebookView({ ...empty, vocabAll: { total: 1, courses: [] }, tab: "fixes" }).empty).toBe("tab");
  });

  it("a course filter that leaves a part empty", () => {
    expect(notebookView({ ...full, tab: "fixes", course: "c2" }).empty).toBe("course");
    expect(notebookView({ ...full, tab: "vocabulary", course: "c1" }).empty).toBe("course");
    expect(notebookView({ ...full, tab: "fixes" }).empty).toBeNull();
    expect(notebookView(full).empty).toBeNull();
  });
});

describe("rowSource", () => {
  const v = notebookView(full);
  const stored = { courseTitle: "Course one (then)", lessonTitle: "Lesson one (then)" };
  const row = { courseId: "c1", lessonId: "l1", ...stored };

  it("shows the current titles and links a readable lesson", () => {
    expect(rowSource(row, v.sources)).toEqual({ courseTitle: "Course one", lessonTitle: "Lesson one", href: "/courses/one/first" });
  });
  it("keeps the stored titles, with no link, when nothing is readable", () => {
    expect(rowSource({ ...row, courseId: "c9", lessonId: "l9" }, v.sources)).toEqual({ ...stored, href: null });
  });
  it("does not link an archived lesson, or one whose course is not readable", () => {
    const archived = notebookView({ ...full, lessons: [lesson({ archived: true })] });
    expect(rowSource(row, archived.sources).href).toBeNull();
    expect(rowSource({ ...row, courseId: null }, v.sources).href).toBeNull();
  });
  it("has nothing for a note with no source", () => {
    expect(rowSource({ courseId: null, lessonId: null, courseTitle: null, lessonTitle: null }, v.sources)).toEqual({
      courseTitle: null, lessonTitle: null, href: null,
    });
  });
});

describe("the folder", () => {
  it("imports only its own modules", () => {
    const dir = new URL(".", import.meta.url);
    const files = readdirSync(dir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"));
    const imports = files.flatMap((f) =>
      [...readFileSync(new URL(f, dir), "utf8").matchAll(/from "([^"]+)"/g)].map((m) => m[1]),
    );
    expect(files.length).toBeGreaterThan(10);
    expect(imports.length).toBeGreaterThan(10);
    expect(imports.filter((i) => !i.startsWith("./"))).toEqual([]);
  });
});
