import { describe, expect, it } from "vitest";
import {
  LISTENS_STORAGE_KEY,
  parseListens,
  readAnonListens,
  recordAnonListen,
  removeAnonListens,
  toListenClaimPayload,
  withListen,
  type ListensStorageBackend,
} from "./anonListens";

function memoryBackend(initial?: string): ListensStorageBackend & { raw(): string | null } {
  let value: string | null = initial ?? null;
  return {
    getItem: (key) => (key === LISTENS_STORAGE_KEY ? value : null),
    setItem: (key, v) => {
      if (key === LISTENS_STORAGE_KEY) value = v;
    },
    raw: () => value,
  };
}

describe("parseListens", () => {
  it("reads nothing from nothing, junk, or another schema version", () => {
    expect(parseListens(null)).toEqual([]);
    expect(parseListens("not json")).toEqual([]);
    expect(parseListens(JSON.stringify({ version: 2, listens: [{ lessonVersionId: "v", blockId: "a" }] }))).toEqual([]);
  });

  it("skips malformed entries and duplicates, keeping order", () => {
    const raw = JSON.stringify({
      version: 1,
      listens: [
        { lessonVersionId: "v1", blockId: "a1" },
        { lessonVersionId: "v1" },
        { lessonVersionId: "", blockId: "a2" },
        "a string",
        { lessonVersionId: "v1", blockId: "a1" },
        { lessonVersionId: "v2", blockId: "a1" },
      ],
    });
    expect(parseListens(raw)).toEqual([
      { lessonVersionId: "v1", blockId: "a1" },
      { lessonVersionId: "v2", blockId: "a1" },
    ]);
  });
});

describe("withListen", () => {
  it("adds a new listen at the end and keeps a repeat in its first place", () => {
    const one = withListen([], { lessonVersionId: "v1", blockId: "a1" });
    const two = withListen(one, { lessonVersionId: "v1", blockId: "a2" });
    expect(withListen(two, { lessonVersionId: "v1", blockId: "a1" })).toEqual(two);
    expect(two.map((l) => l.blockId)).toEqual(["a1", "a2"]);
  });

  it("caps the store at the most recent 500", () => {
    let listens = withListen([], { lessonVersionId: "v", blockId: "b0" });
    for (let i = 1; i <= 500; i++) listens = withListen(listens, { lessonVersionId: "v", blockId: `b${i}` });
    expect(listens).toHaveLength(500);
    expect(listens[0].blockId).toBe("b1");
    expect(listens[499].blockId).toBe("b500");
  });
});

describe("recordAnonListen / readAnonListens / removeAnonListens", () => {
  it("round-trips through the store under alliengll.listens.v1", () => {
    const backend = memoryBackend();
    recordAnonListen("v1", "a1", backend);
    recordAnonListen("v1", "a1", backend);
    recordAnonListen("v1", "a2", backend);
    expect(JSON.parse(backend.raw() ?? "")).toEqual({
      version: 1,
      listens: [
        { lessonVersionId: "v1", blockId: "a1" },
        { lessonVersionId: "v1", blockId: "a2" },
      ],
    });
    expect(readAnonListens(backend)).toHaveLength(2);
  });

  it("ignores an empty version or block", () => {
    const backend = memoryBackend();
    recordAnonListen("", "a1", backend);
    recordAnonListen("v1", "", backend);
    expect(backend.raw()).toBeNull();
  });

  it("removes only the given listens, keeping one recorded meanwhile", () => {
    const backend = memoryBackend();
    recordAnonListen("v1", "a1", backend);
    const sent = readAnonListens(backend);
    recordAnonListen("v1", "a2", backend);
    removeAnonListens(sent, backend);
    expect(readAnonListens(backend)).toEqual([{ lessonVersionId: "v1", blockId: "a2" }]);
  });

  it("never throws on a store that throws", () => {
    const broken: ListensStorageBackend = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(() => recordAnonListen("v1", "a1", broken)).not.toThrow();
    expect(readAnonListens(broken)).toEqual([]);
    expect(() => removeAnonListens([{ lessonVersionId: "v1", blockId: "a1" }], broken)).not.toThrow();
  });

  it("does nothing without a store (server render)", () => {
    expect(readAnonListens(null)).toEqual([]);
    expect(() => recordAnonListen("v1", "a1", null)).not.toThrow();
  });
});

describe("toListenClaimPayload", () => {
  it("uses the field names claim_pending_claim reads (migration 126), and no attempt_id", () => {
    const [el] = toListenClaimPayload([{ lessonVersionId: "v1", blockId: "a1" }]);
    expect(el).toEqual({ kind: "listen", lesson_version_id: "v1", block_id: "a1" });
    expect("attempt_id" in el).toBe(false);
  });
});
