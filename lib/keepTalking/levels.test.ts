import { describe, expect, it } from "vitest";
import { initialLevel, isKtLevel, levelFromCourse } from "./levels";

describe("levelFromCourse", () => {
  it("maps A1 to A2 and C2 to C1, the rest to themselves", () => {
    expect(["A1", "A2", "B1", "B2", "C1", "C2"].map(levelFromCourse)).toEqual(["A2", "A2", "B1", "B2", "C1", "C1"]);
  });
  it("is null for anything else", () => {
    expect(levelFromCourse(null)).toBeNull();
    expect(levelFromCourse("B1+")).toBeNull();
    expect(levelFromCourse("b1")).toBeNull();
  });
});

describe("initialLevel", () => {
  it("prefers the saved pick, then the course opened last, then B1", () => {
    expect(initialLevel("C1", "A2")).toBe("C1");
    expect(initialLevel(null, "A2")).toBe("A2");
    expect(initialLevel(null, "C2")).toBe("C1");
    expect(initialLevel(null, null)).toBe("B1");
    expect(initialLevel(null, "X9")).toBe("B1");
  });
  it("knows its five levels", () => {
    expect(["A2", "B1", "B1+", "B2", "C1"].every(isKtLevel)).toBe(true);
    expect(isKtLevel("A1")).toBe(false);
  });
});
