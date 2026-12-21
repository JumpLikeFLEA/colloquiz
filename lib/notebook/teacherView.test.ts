import { describe, expect, it } from "vitest";
import { teacherNotebook } from "./teacherView";

const loc = (lesson: string, course = "c1") => ({
  course_id: course,
  course_title: `Course ${course}`,
  lesson_id: lesson,
  lesson_title: `Lesson ${lesson}`,
});
const said = (id: string, phrase: string, at: string, lesson = "l1", over = {}) => ({
  id, kind: "said", phrase, phrase_key: phrase.toLowerCase(), quote: `I said ${phrase}`, exact: true, correction: null, created_at: at, ...loc(lesson), ...over,
});

describe("teacherNotebook", () => {
  it("groups by course and lesson, newest first", () => {
    const out = teacherNotebook({
      entries: [
        { id: "f", kind: "fix", quote: "I have went", correction: "I went", created_at: "2026-11-02T10:00:00Z", ...loc("l1") },
        { id: "g", kind: "fix", quote: "He go", correction: "He goes", created_at: "2026-11-05T10:00:00Z", ...loc("l2") },
      ],
      summaries: [
        { kind: "first", summary: "Clear.", goal: "Use linkers.", next_step: null, taken_at: "2026-11-01T10:00:00Z", ...loc("l1") },
        { kind: "final", summary: "Smoother.", goal: null, next_step: "Try more.", taken_at: "2026-11-05T10:00:00Z", ...loc("l2") },
      ],
    });
    expect(out).not.toBeNull();
    expect(out!.map((c) => c.courseId)).toEqual(["c1"]);
    const [l2, l1] = out![0].lessons;
    expect([l2.lessonId, l1.lessonId]).toEqual(["l2", "l1"]);
    expect(l1.fixes.map((f) => f.correction)).toEqual(["I went"]);
    expect(l1.summaries[0].follow).toEqual({ label: "goal", text: "Use linkers." });
    expect(l2.summaries[0].follow).toEqual({ label: "next_step", text: "Try more." });
  });

  it("PROG-025: a fix carries its explanation, a blank one reads as none", () => {
    const out = teacherNotebook({
      entries: [
        { id: "f1", kind: "fix", quote: "I have went", correction: "I went", explanation: "Past simple.", created_at: "2026-11-02T10:00:00Z", ...loc("l1") },
        { id: "f2", kind: "fix", quote: "He go", correction: "He goes", explanation: " ", created_at: "2026-11-01T10:00:00Z", ...loc("l1") },
        { id: "f3", kind: "fix", quote: "She don't", correction: "She doesn't", created_at: "2026-10-31T10:00:00Z", ...loc("l1") },
      ],
      summaries: [],
    });
    expect(out![0].lessons[0].fixes.map((f) => f.explanation)).toEqual(["Past simple.", null, null]);
  });

  it("never draws an own note or a said phrase, even if one were returned (VOC-006)", () => {
    const out = teacherNotebook({
      entries: [
        { id: "o", kind: "own", phrase: "private", note: "mine", created_at: "2026-11-01T10:00:00Z", ...loc("l1") },
        said("s", "said aloud", "2026-11-01T10:00:00Z"),
        { id: "f", kind: "fix", quote: "I have went", correction: "kept", created_at: "2026-11-01T10:00:00Z", ...loc("l1") },
      ],
      summaries: [],
    });
    expect(JSON.stringify(out)).not.toContain("private");
    expect(JSON.stringify(out)).not.toContain("said aloud");
    // The positive control: the fix beside them is drawn.
    expect(out![0].lessons[0].fixes.map((f) => f.correction)).toEqual(["kept"]);
  });

  it("is empty for empty lists and null for an unexpected shape", () => {
    expect(teacherNotebook({ entries: [], summaries: [] })).toEqual([]);
    expect(teacherNotebook(null)).toBeNull();
    expect(teacherNotebook({ entries: [] })).toBeNull();
    expect(teacherNotebook([])).toBeNull();
  });

  it("drops rows that do not read and summaries with nothing to draw", () => {
    const out = teacherNotebook({
      entries: [{ id: "x", kind: "said", created_at: "2026-11-01T10:00:00Z", ...loc("l1") }],
      summaries: [{ kind: "first", summary: " ", goal: null, taken_at: "2026-11-01T10:00:00Z", ...loc("l1") }],
    });
    expect(out).toEqual([]);
  });
});
