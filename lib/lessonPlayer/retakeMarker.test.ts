import { describe, expect, it } from "vitest";
import { markRetake, retakeSince, RETAKE_STORAGE_KEY } from "./retakeMarker";

function memory(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    data,
  };
}

describe("retake marker", () => {
  it("records and reads a retake per lesson version", () => {
    const s = memory();
    expect(retakeSince("v1", s)).toBeNull();
    markRetake("v1", "2026-12-08T10:00:00.000Z", s);
    markRetake("v2", "2026-12-08T11:00:00.000Z", s);
    expect(retakeSince("v1", s)).toBe("2026-12-08T10:00:00.000Z");
    expect(retakeSince("v2", s)).toBe("2026-12-08T11:00:00.000Z");
  });

  it("reads junk as no retake, and needs a version", () => {
    expect(retakeSince("v1", memory({ [RETAKE_STORAGE_KEY]: "{not json" }))).toBeNull();
    expect(retakeSince("v1", memory({ [RETAKE_STORAGE_KEY]: '{"v1": 5}' }))).toBeNull();
    expect(retakeSince("", memory({ [RETAKE_STORAGE_KEY]: '{"": "x"}' }))).toBeNull();
  });

  it("does not throw when storage refuses the write", () => {
    const broken = { getItem: () => null, setItem: () => { throw new Error("quota"); } };
    expect(() => markRetake("v1", "2026-12-08T10:00:00.000Z", broken)).not.toThrow();
    expect(() => markRetake("v1", "x", null)).not.toThrow();
  });
});
