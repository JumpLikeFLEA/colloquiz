import { describe, expect, it } from "vitest";
import { isCheckId, toWritingCheckListRow } from "./studioList";

const ID = "4651bdf0-945b-4e68-be50-1e51c6ca75af";

const raw = {
  id: ID,
  user_id: "u1",
  course_id: "c1",
  lesson_id: "l1",
  block_id: "w1",
  created_at: "2026-12-14T10:00:00Z",
};

describe("toWritingCheckListRow", () => {
  it("maps a list row", () => {
    expect(toWritingCheckListRow(raw)).toEqual({
      checkId: ID,
      userId: "u1",
      courseId: "c1",
      lessonId: "l1",
      blockId: "w1",
      checkedAt: "2026-12-14T10:00:00Z",
    });
  });

  it("drops a row missing any id or the time", () => {
    for (const key of Object.keys(raw)) {
      expect(toWritingCheckListRow({ ...raw, [key]: null }), key).toBeNull();
      expect(toWritingCheckListRow({ ...raw, [key]: "" }), key).toBeNull();
    }
    expect(toWritingCheckListRow(null)).toBeNull();
    expect(toWritingCheckListRow("x")).toBeNull();
  });
});

describe("isCheckId", () => {
  it("takes a UUID and nothing else", () => {
    expect(isCheckId(ID)).toBe(true);
    expect(isCheckId("not-a-uuid")).toBe(false);
    expect(isCheckId("")).toBe(false);
  });
});
