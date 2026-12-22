import { describe, expect, it } from "vitest";
import { clearLegacyMatchBest, LEGACY_MATCH_BEST_KEY, type RemovableStore } from "./clearMatchBest";

function memoryStore(initial: Record<string, string> = {}): RemovableStore & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    removeItem: (k) => {
      delete data[k];
    },
  };
}

describe("clearLegacyMatchBest", () => {
  it("removes the old best-time key and leaves every other key", () => {
    const store = memoryStore({ [LEGACY_MATCH_BEST_KEY]: '{"version":1,"best":{"all":12340}}', "alliengll.other": "x" });
    expect(clearLegacyMatchBest(store)).toBe(true);
    expect(store.data).toEqual({ "alliengll.other": "x" });
  });

  it("is a no-op the second time, and when the key was never there", () => {
    const store = memoryStore({ [LEGACY_MATCH_BEST_KEY]: "{}" });
    expect(clearLegacyMatchBest(store)).toBe(true);
    expect(clearLegacyMatchBest(store)).toBe(false);
    expect(clearLegacyMatchBest(memoryStore())).toBe(false);
  });

  it("the key is the one VOC-010 wrote", () => {
    expect(LEGACY_MATCH_BEST_KEY).toBe("alliengll.quiz.matchBest.v1");
  });

  it("never throws: no store, or a store that throws on read or on remove", () => {
    expect(clearLegacyMatchBest(null)).toBe(false);
    const throwsOnRead: RemovableStore = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      removeItem: () => {},
    };
    expect(clearLegacyMatchBest(throwsOnRead)).toBe(false);
    const throwsOnRemove: RemovableStore = {
      getItem: () => "{}",
      removeItem: () => {
        throw new Error("SecurityError");
      },
    };
    expect(clearLegacyMatchBest(throwsOnRemove)).toBe(false);
  });
});
