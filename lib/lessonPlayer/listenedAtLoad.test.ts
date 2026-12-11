import { describe, expect, it } from "vitest";
import { LISTENS_STORAGE_KEY, parseListens } from "./anonListens";
import { LISTENS_KEY, readListenedBlockIds } from "./listenedAtLoad";

const listenedBlockIds = (raw: string | null, version: string) => readListenedBlockIds(version, () => raw);

describe("listenedAtLoad (PLAY-027)", () => {
  it("reads anonListens' own store key", () => {
    expect(LISTENS_KEY).toBe(LISTENS_STORAGE_KEY);
  });

  it("returns one version's block ids, as parseListens reads them", () => {
    const raw = JSON.stringify({
      version: 1,
      listens: [
        { lessonVersionId: "v1", blockId: "a1" },
        { lessonVersionId: "v2", blockId: "a2" },
        { lessonVersionId: "v1", blockId: "a3" },
        { lessonVersionId: "v1" },
        null,
      ],
    });
    const viaParse = parseListens(raw).filter((l) => l.lessonVersionId === "v1").map((l) => l.blockId);
    expect(listenedBlockIds(raw, "v1")).toEqual(["a1", "a3"]);
    expect(listenedBlockIds(raw, "v1")).toEqual(viaParse);
  });

  it("is empty for anything unreadable", () => {
    expect(listenedBlockIds(null, "v1")).toEqual([]);
    expect(listenedBlockIds("not json", "v1")).toEqual([]);
    expect(listenedBlockIds(JSON.stringify({ version: 2, listens: [{ lessonVersionId: "v1", blockId: "a" }] }), "v1")).toEqual([]);
  });
});
