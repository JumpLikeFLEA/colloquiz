import { describe, expect, it } from "vitest";
import { moreCoursesLabel } from "./moreCourses";

describe("moreCoursesLabel", () => {
  it("words the spec's counts", () => {
    expect(moreCoursesLabel(3, "ru")).toBe("Ещё три курса");
    expect(moreCoursesLabel(2, "ru")).toBe("Ещё два курса");
    expect(moreCoursesLabel(4, "ru")).toBe("Ещё четыре курса");
    expect(moreCoursesLabel(3, "en")).toBe("Three more courses");
    expect(moreCoursesLabel(4, "en")).toBe("Four more courses");
  });

  it("agrees in the singular and past five", () => {
    expect(moreCoursesLabel(1, "ru")).toBe("Ещё один курс");
    expect(moreCoursesLabel(5, "ru")).toBe("Ещё пять курсов");
    expect(moreCoursesLabel(1, "en")).toBe("One more course");
    expect(moreCoursesLabel(6, "ru")).toBe("Ещё 6 курсов");
    expect(moreCoursesLabel(22, "ru")).toBe("Ещё 22 курса");
    expect(moreCoursesLabel(7, "en")).toBe("7 more courses");
  });
});
