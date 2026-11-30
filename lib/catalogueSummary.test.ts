import { describe, expect, it } from "vitest";
import { coursePrice, summariseLessons } from "./catalogueSummary";

const published = (minutes: number | null) => ({
  estimated_minutes: minutes,
  published_version_id: "v1",
  archived_at: null,
});

describe("summariseLessons", () => {
  it("counts lessons and sums their minutes", () => {
    expect(summariseLessons([published(8), published(12), published(10)])).toEqual({
      lessonCount: 3,
      totalMinutes: 30,
    });
  });

  it("returns null minutes when any counted lesson has no estimate (a partial sum would understate the course)", () => {
    expect(summariseLessons([published(8), published(null)])).toEqual({
      lessonCount: 2,
      totalMinutes: null,
    });
  });

  it("returns zero lessons and null minutes for a course with no lessons", () => {
    expect(summariseLessons([])).toEqual({ lessonCount: 0, totalMinutes: null });
  });

  it("excludes never-published lessons (the editor read policy returns drafts to a signed-in editor)", () => {
    const draft = { estimated_minutes: 99, published_version_id: null, archived_at: null };
    expect(summariseLessons([published(10), draft])).toEqual({ lessonCount: 1, totalMinutes: 10 });
  });

  it("excludes archived lessons", () => {
    const archived = { estimated_minutes: 99, published_version_id: "v2", archived_at: "2026-09-01T00:00:00Z" };
    expect(summariseLessons([published(10), archived])).toEqual({ lessonCount: 1, totalMinutes: 10 });
  });

  it("does not let an excluded draft's missing estimate null out the total", () => {
    const draft = { estimated_minutes: null, published_version_id: null, archived_at: null };
    expect(summariseLessons([published(10), draft])).toEqual({ lessonCount: 1, totalMinutes: 10 });
  });
});

describe("coursePrice", () => {
  const row = (access_level: string, over: Partial<{ published_version_id: string | null; archived_at: string | null }> = {}) => ({
    estimated_minutes: 5,
    published_version_id: "v1" as string | null,
    archived_at: null as string | null,
    access_level,
    ...over,
  });
  it("is free when no counted lesson is entitled", () => {
    expect(coursePrice([row("anyone"), row("anyone")])).toBe("free");
  });
  it("is free for a course with only sign-in lessons (an account costs nothing)", () => {
    expect(coursePrice([row("signed_in"), row("signed_in")])).toBe("free");
  });
  it("is paid when one counted lesson is entitled", () => {
    expect(coursePrice([row("anyone"), row("entitled")])).toBe("paid");
  });
  it("ignores an entitled lesson that is a draft or archived", () => {
    expect(coursePrice([row("anyone"), row("entitled", { published_version_id: null })])).toBe("free");
    expect(coursePrice([row("anyone"), row("entitled", { archived_at: "2026-01-01" })])).toBe("free");
  });
  it("has no price when no lesson counts (positive control: published, the same row gives one)", () => {
    expect(coursePrice([])).toBeNull();
    expect(coursePrice([row("entitled", { published_version_id: null })])).toBeNull();
    expect(coursePrice([row("entitled")])).toBe("paid");
  });
});
