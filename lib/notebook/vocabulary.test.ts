import { describe, expect, it, vi } from "vitest";
import { courseParam, cursorParam, parseCursor, parseVocabularyPage, translationState } from "./vocabulary";

const ID = "c0020000-0000-4000-8000-000000000001";
const word = (over: Record<string, unknown> = {}) => ({
  id: ID,
  phrase: "on second thought",
  translation: "если подумать",
  translation_source: "author",
  note: null,
  context: "On second thought, I'll stay.",
  origin: "lesson_text",
  course_id: "c1",
  course_title: "Course one",
  lesson_id: "l1",
  lesson_title: "Lesson one",
  box: 0,
  box_changed_at: null,
  audio_key: null,
  fits_rule: true,
  meaning: "Now that I think again.",
  meaning_source: "ai",
  example: "On second thought, let's walk.",
  example_source: "ai",
  created_at: "2026-12-20T10:00:00.123456+00:00",
  ...over,
});

describe("parseVocabularyPage", () => {
  it("reads a first page: words, next, total and the courses", () => {
    const page = parseVocabularyPage({
      words: [word()],
      next: { created_at: "2026-12-20T10:00:00.123456+00:00", id: ID },
      total: 51,
      courses: [{ course_id: "c1", title: "Course one", count: 51 }],
    });
    expect(page).toEqual({
      words: [
        {
          id: ID,
          phrase: "on second thought",
          translation: "если подумать",
          translationSource: "author",
          note: null,
          context: "On second thought, I'll stay.",
          origin: "lesson_text",
          courseId: "c1",
          courseTitle: "Course one",
          lessonId: "l1",
          lessonTitle: "Lesson one",
          fitsRule: true,
          meaning: "Now that I think again.",
          example: "On second thought, let's walk.",
          box: 0,
          audioKey: null,
          createdAt: "2026-12-20T10:00:00.123456+00:00",
        },
      ],
      next: { createdAt: "2026-12-20T10:00:00.123456+00:00", id: ID },
      total: 51,
      courses: [{ courseId: "c1", title: "Course one", count: 51 }],
    });
  });

  it("a later page has no courses and may have no next", () => {
    expect(parseVocabularyPage({ words: [], next: null, total: 0 })).toEqual({ words: [], next: null, total: 0, courses: null });
  });

  it("is null for anything that is not a page, never an empty list", () => {
    for (const raw of [null, [], "x", { words: [] }, { words: {}, total: 1 }, { words: [], total: -1 }, { words: [], total: 1, next: { id: 1 } }, { words: [], total: 1, courses: {} }]) {
      expect(parseVocabularyPage(raw)).toBeNull();
    }
  });

  it("drops and reports a word that does not read", () => {
    const onInvalid = vi.fn();
    const page = parseVocabularyPage({ words: [word(), word({ origin: "said" }), word({ fits_rule: null }), { id: "x" }], next: null, total: 4 }, onInvalid);
    expect(page?.words).toHaveLength(1);
    expect(onInvalid).toHaveBeenCalledTimes(3);
  });

  it("reads the Study box, 0 to 5, and drops a word whose box is not one", () => {
    const onInvalid = vi.fn();
    const page = parseVocabularyPage({ words: [word({ box: 0 }), word({ box: 5 }), word({ box: 6 }), word({ box: "1" }), word({ box: null })], next: null, total: 5 }, onInvalid);
    expect(page?.words.map((w) => w.box)).toEqual([0, 5]);
    expect(onInvalid).toHaveBeenCalledTimes(3);
  });

  it("reads the clip's key (VOC-004), and a blank or missing one as none", () => {
    const page = parseVocabularyPage({ words: [word({ audio_key: "shared/a.mp3" }), word({ audio_key: "" }), word({ audio_key: undefined })], next: null, total: 3 });
    expect(page?.words.map((w) => w.audioKey)).toEqual(["shared/a.mp3", null, null]);
  });

  it("a blank translation or note reads as none, and a source without a translation as none", () => {
    const w = parseVocabularyPage({ words: [word({ translation: " ", note: "", translation_source: "ai" })], next: null, total: 1 })!.words[0];
    expect([w.translation, w.note, w.translationSource]).toEqual([null, null, null]);
  });

  it("a missing or blank meaning and example read as none (a word from before migration 143)", () => {
    const [a, b] = parseVocabularyPage({ words: [word({ meaning: undefined, example: undefined }), word({ meaning: " ", example: "" })], next: null, total: 2 })!.words;
    expect([a.meaning, a.example, b.meaning, b.example]).toEqual([null, null, null, null]);
  });
});

describe("translationState", () => {
  const base = { translation: null, fitsRule: true, origin: "lesson_text" as const, phrase: "get rid of" };
  it.each([
    ["ready", { ...base, translation: "избавиться" }],
    ["pending", base],
    ["pending", { ...base, origin: "fix" as const }],
    ["none", { ...base, origin: "import" as const }],
    ["none", { ...base, phrase: "избавиться от" }],
    ["outside", { ...base, fitsRule: false, origin: "import" as const }],
  ])("%s", (want, w) => {
    expect(translationState(w)).toBe(want);
  });
});

describe("the page cursor", () => {
  it("round-trips, microseconds and offset kept", () => {
    const c = { createdAt: "2026-12-20T10:00:00.123456+00:00", id: ID };
    expect(parseCursor(cursorParam(c))).toEqual(c);
    expect(parseCursor(new URLSearchParams({ before: cursorParam(c) }).get("before"))).toEqual(c);
  });

  it("anything else is the first page", () => {
    for (const raw of [undefined, null, "", ID, `_${ID}`, `nonsense_${ID}`, "2026-12-20T10:00:00Z_x", ["2026-12-20T10:00:00Z_" + ID]]) {
      expect(parseCursor(raw)).toBeNull();
    }
  });

  it("a course param is a uuid or nothing", () => {
    expect([ID, "c1", "", undefined, [ID]].map(courseParam)).toEqual([ID, null, null, null, null]);
  });
});
