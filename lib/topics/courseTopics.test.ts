import { describe, expect, it, vi } from "vitest";
import {
  applyImportTopics,
  courseTopicChoices,
  courseTopicErrorMessage,
  topicOptionLabel,
  unusableTopicCodes,
  type TopicOption,
} from "./courseTopics";

const t = (code: string, position: number, archivedAt: string | null = null): TopicOption => ({
  code,
  labelEn: code.toUpperCase(),
  labelRu: `ru-${code}`,
  position,
  archivedAt,
});

describe("courseTopicChoices", () => {
  const topics = [t("idioms", 3), t("songs", 1), t("old", 2, "2026-01-01T00:00:00Z"), t("travel", 4), t("gone", 5, "2026-01-01T00:00:00Z")];

  it("lists active topics in position order with the course's ticks, retired ones the course has apart", () => {
    const r = courseTopicChoices(topics, ["travel", "old", "songs"]);
    expect(r.active.map((a) => [a.topic.code, a.checked])).toEqual([
      ["songs", true],
      ["idioms", false],
      ["travel", true],
    ]);
    expect(r.retiredLinked.map((x) => x.code)).toEqual(["old"]);
  });

  it("shows nothing retired when the course has none, and nothing at all with no topics", () => {
    expect(courseTopicChoices(topics, []).retiredLinked).toEqual([]);
    expect(courseTopicChoices([], ["x"])).toEqual({ active: [], retiredLinked: [] });
  });

  it("labels as English · Русский", () => {
    expect(topicOptionLabel({ labelEn: "Songs", labelRu: "Песни" })).toBe("Songs · Песни");
  });
});

describe("courseTopicErrorMessage", () => {
  it("knows the RPC codes and falls back", () => {
    expect(courseTopicErrorMessage("retired_topic")).toMatch(/retired/);
    expect(courseTopicErrorMessage("nope")).toBe("Could not save the topics.");
    expect(courseTopicErrorMessage(undefined)).toBe("Could not save the topics.");
  });
});

describe("unusableTopicCodes", () => {
  it("separates unknown from retired", () => {
    const rows = [t("songs", 1), t("old", 2, "2026-01-01T00:00:00Z")];
    expect(unusableTopicCodes(["songs", "old", "zzz"], rows)).toEqual({ unknown: ["zzz"], retired: ["old"] });
    expect(unusableTopicCodes(["songs"], rows)).toEqual({ unknown: [], retired: [] });
  });
});

describe("applyImportTopics", () => {
  const active = async () => ["songs", "idioms"];

  it("absent: calls nothing and leaves the links alone", async () => {
    const apply = vi.fn();
    expect(await applyImportTopics(undefined, apply, active)).toEqual({ status: "untouched" });
    expect(apply).not.toHaveBeenCalled();
  });

  it("present: applies the codes, and an empty list is applied too", async () => {
    const apply = vi.fn().mockResolvedValue({ ok: true });
    expect(await applyImportTopics(["songs", "idioms"], apply, active)).toEqual({ status: "applied", count: 2 });
    expect(apply).toHaveBeenCalledWith(["songs", "idioms"]);
    expect(await applyImportTopics([], apply, active)).toEqual({ status: "applied", count: 0 });
    expect(apply).toHaveBeenLastCalledWith([]);
  });

  it("unknown: fails naming the code and the active codes", async () => {
    const apply = vi.fn().mockResolvedValue({ ok: false, error: "unknown_topic", code: "zzz" });
    const r = await applyImportTopics(["zzz"], apply, active);
    expect(r.status).toBe("failed");
    if (r.status === "failed") expect(r.message).toBe("unknown topic code(s): zzz. Active codes: idioms, songs.");
  });

  it("retired: fails naming the code and the active codes", async () => {
    const apply = vi.fn().mockResolvedValue({ ok: false, error: "retired_topic", code: "old" });
    const r = await applyImportTopics(["old"], apply, active);
    expect(r.status).toBe("failed");
    if (r.status === "failed") expect(r.message).toBe("retired topic code(s): old. Active codes: idioms, songs.");
  });

  it("any other refusal fails with its code", async () => {
    const apply = vi.fn().mockResolvedValue({ ok: false, error: "course_not_found" });
    const r = await applyImportTopics(["songs"], apply, active);
    expect(r).toEqual({ status: "failed", message: "topics could not be applied (course_not_found)." });
  });
});
