import { describe, expect, it } from "vitest";
import { latestOpenByCourse } from "./lastOpened";

describe("latestOpenByCourse", () => {
  it("keeps the first (newest) time per course from rows read newest first", () => {
    const m = latestOpenByCourse([
      { last_opened_at: "2026-12-23T10:00:00Z", lessons: { course_id: "b" } },
      { last_opened_at: "2026-12-22T10:00:00Z", lessons: [{ course_id: "a" }] },
      { last_opened_at: "2026-12-10T10:00:00Z", lessons: { course_id: "b" } },
    ]);
    expect([...m]).toEqual([
      ["b", "2026-12-23T10:00:00Z"],
      ["a", "2026-12-22T10:00:00Z"],
    ]);
  });

  it("skips a row whose lesson did not read, and is empty with no rows", () => {
    expect(latestOpenByCourse([{ last_opened_at: "2026-12-01T00:00:00Z", lessons: null }, { last_opened_at: "2026-12-01T00:00:00Z", lessons: [] }]).size).toBe(0);
    expect(latestOpenByCourse([]).size).toBe(0);
  });
});
