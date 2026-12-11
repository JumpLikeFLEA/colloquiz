import { describe, expect, it } from "vitest";
import { countsAsListened, LISTEN_FRACTION, playedSeconds, SHORT_CLIP_SECONDS, type PlayedRanges } from "./listenThreshold";

function ranges(...pairs: [number, number][]): PlayedRanges {
  return { length: pairs.length, start: (i) => pairs[i][0], end: (i) => pairs[i][1] };
}

describe("listenThreshold (0310 Decision 1)", () => {
  it("keeps the decided numbers", () => {
    expect(LISTEN_FRACTION).toBe(0.8);
    expect(SHORT_CLIP_SECONDS).toBe(10);
  });

  it("sums the played ranges", () => {
    expect(playedSeconds(ranges())).toBe(0);
    expect(playedSeconds(ranges([0, 12], [30, 45]))).toBe(27);
  });

  it("counts a long clip at 80% played, not before", () => {
    expect(countsAsListened({ played: ranges([0, 79.9]), duration: 100, ended: false })).toBe(false);
    expect(countsAsListened({ played: ranges([0, 80]), duration: 100, ended: false })).toBe(true);
    expect(countsAsListened({ played: ranges([0, 40], [50, 90]), duration: 100, ended: false })).toBe(true);
  });

  it("does not count a scrub to the end: ended, but little played", () => {
    expect(countsAsListened({ played: ranges([0, 5], [99, 100]), duration: 100, ended: true })).toBe(false);
  });

  it("counts a clip under 10 s on ended, and only then", () => {
    expect(countsAsListened({ played: ranges([0, 9]), duration: 9.5, ended: false })).toBe(false);
    expect(countsAsListened({ played: ranges([8, 9.5]), duration: 9.5, ended: true })).toBe(true);
  });

  it("a 10 s clip follows the 80% rule", () => {
    expect(countsAsListened({ played: ranges([0, 8]), duration: 10, ended: false })).toBe(true);
    expect(countsAsListened({ played: ranges([9, 10]), duration: 10, ended: true })).toBe(false);
  });

  it("counts on ended when the length is unknown", () => {
    expect(countsAsListened({ played: ranges([0, 300]), duration: Number.NaN, ended: false })).toBe(false);
    expect(countsAsListened({ played: ranges(), duration: Number.POSITIVE_INFINITY, ended: true })).toBe(true);
  });
});
