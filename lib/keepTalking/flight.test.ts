import { describe, expect, it } from "vitest";
import {
  bandPaths,
  clock,
  dinoBox,
  dinoTilt,
  downsample,
  EMPTY_FLOOR,
  FLOOR_TICKS,
  hillShift,
  hillSpeed,
  MAX_FLOOR,
  MAX_TICKS,
  MIN_RMS,
  NOISE_K,
  nextFloor,
  onlySilence,
  resultPaths,
  resultPoints,
  rms,
  scenePaths,
  START_POINT,
  startTake,
  stepFlight,
  takeSeconds,
  takeTick,
  TICKS_PER_SECOND,
  voiceLine,
  voiceStrength,
  type TakeState,
} from "./flight";

const QUIET = 0.002;
const LOUD = 0.2;

/** Feed `seconds` of one level into a take. */
function feed(s: TakeState, value: number, seconds: number) {
  const n = Math.round(seconds * TICKS_PER_SECOND);
  for (let i = 0; i < n; i++) takeTick(s, value, s.ticks / TICKS_PER_SECOND);
}

describe("noise floor and voice", () => {
  it("takes the mean of the first 0.5 s, then drops to any lower 0.5 s mean", () => {
    let f = EMPTY_FLOOR;
    for (let i = 0; i < FLOOR_TICKS - 1; i++) f = nextFloor(f, 0.004);
    expect(f.floor).toBeNull();
    f = nextFloor(f, 0.004);
    expect(f.floor).toBeCloseTo(0.004);
    for (let i = 0; i < FLOOR_TICKS; i++) f = nextFloor(f, 0.3);
    expect(f.floor).toBeCloseTo(0.004);
    for (let i = 0; i < FLOOR_TICKS; i++) f = nextFloor(f, 0.001);
    expect(f.floor).toBeCloseTo(0.001);
  });

  it("hears speech that starts at tick 0, with no quiet gap, from the first tick on", () => {
    // Speech-like: loud, dipping to 0.4 × LOUD every few ticks, never 0.5 s of quiet.
    const s = startTake(START_POINT);
    for (let i = 0; i < 5 * TICKS_PER_SECOND; i++) {
      const value = LOUD * (i % 7 < 2 ? 0.4 : 0.7 + 0.3 * Math.sin(i / 3));
      takeTick(s, value, s.ticks / TICKS_PER_SECOND);
    }
    expect(s.ticks).toBe(5 * TICKS_PER_SECOND);
    expect(onlySilence(s)).toBe(false);
    expect(s.voiceTicks).toBe(s.ticks);
    expect(s.pauses).toBe(0);
    expect(s.floor.floor).toBeLessThanOrEqual(MAX_FLOOR);
  });

  it("hears a learner who starts talking at once, through their first pause and after it", () => {
    const s = startTake(START_POINT);
    feed(s, LOUD, 2);
    expect(s.floor.floor).toBe(MAX_FLOOR);
    expect(s.voiceTicks).toBe(2 * TICKS_PER_SECOND);
    feed(s, QUIET, 0.6);
    expect(s.floor.floor).toBeLessThan(MAX_FLOOR);
    const before = s.voiceTicks;
    feed(s, LOUD, 1);
    expect(s.voiceTicks - before).toBe(TICKS_PER_SECOND);
    expect(s.pauses).toBe(0);
  });

  it("caps the floor at MAX_FLOOR, so the line never rises above MAX_FLOOR × k", () => {
    let f = EMPTY_FLOOR;
    for (let i = 0; i < FLOOR_TICKS; i++) f = nextFloor(f, LOUD);
    expect(f.floor).toBe(MAX_FLOOR);
    expect(voiceLine(f.floor)).toBeCloseTo(MAX_FLOOR * NOISE_K);
    // A quieter room under the cap still sets the floor as before.
    for (let i = 0; i < FLOOR_TICKS; i++) f = nextFloor(f, QUIET);
    expect(f.floor).toBeCloseTo(QUIET);
  });

  it("puts the line at floor × k, never under MIN_RMS", () => {
    expect(voiceLine(null)).toBe(MIN_RMS);
    expect(voiceLine(0.001)).toBe(MIN_RMS);
    expect(voiceLine(0.02)).toBeCloseTo(0.02 * NOISE_K);
  });

  it("grows the strength with the volume above the line, from 0 to 1", () => {
    expect(voiceStrength(0.01, 0.01)).toBe(0);
    expect(voiceStrength(0.005, 0.01)).toBe(0);
    const a = voiceStrength(0.015, 0.01);
    const b = voiceStrength(0.025, 0.01);
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(voiceStrength(1, 0.01)).toBe(1);
  });

  it("computes RMS", () => {
    expect(rms([])).toBe(0);
    expect(rms([0.5, -0.5, 0.5, -0.5])).toBeCloseTo(0.5);
  });
});

describe("the owner's table", () => {
  it("rises towards 0.72 + 0.28·sin(1.7t) by 0.06, falls to 0.05 by 0.05, and widens by 0.14", () => {
    const up = stepFlight({ h: 0.1, w: 0.12 }, true, 1, 0);
    expect(up.h).toBeCloseTo(0.1 + (0.72 - 0.1) * 0.06);
    expect(up.w).toBeCloseTo(0.12 + (1 - 0.12) * 0.14);
    const down = stepFlight({ h: 0.9, w: 1 }, false, 0, 0);
    expect(down.h).toBeCloseTo(0.9 + (0.05 - 0.9) * 0.05);
    expect(down.w).toBeCloseTo(1 + (0.12 - 1) * 0.14);
    const t = 0.5;
    const target = 0.72 + 0.28 * Math.sin(1.7 * t);
    expect(stepFlight({ h: 0.2, w: 0.5 }, true, 0, t).h).toBeCloseTo(0.2 + (target - 0.2) * 0.06);
    expect(stepFlight({ h: 0.2, w: 0.5 }, true, 0, t).w).toBeCloseTo(0.5 + (0.55 - 0.5) * 0.14);
  });

  it("settles high while talking and low in a pause", () => {
    const s = startTake(START_POINT);
    feed(s, QUIET, 0.5);
    feed(s, LOUD, 5);
    expect(s.flight.h).toBeGreaterThan(0.4);
    expect(s.flight.w).toBeGreaterThan(0.9);
    feed(s, QUIET, 5);
    expect(s.flight.h).toBeLessThan(0.1);
    expect(s.flight.w).toBeCloseTo(0.12, 2);
  });
});

describe("a take", () => {
  it("saves one {h, w} per tick and stops at 1,800 ticks (90 s)", () => {
    const s = startTake(START_POINT);
    let going = true;
    let calls = 0;
    while (going && calls < 5000) {
      going = takeTick(s, calls % 40 < 30 ? LOUD : QUIET, calls / TICKS_PER_SECOND);
      calls += 1;
    }
    expect(calls).toBe(MAX_TICKS);
    expect(s.ticks).toBe(1800);
    expect(s.points).toHaveLength(1800);
    expect(takeTick(s, LOUD, 99)).toBe(false);
    expect(s.points).toHaveLength(1800);
    expect(takeSeconds(s.ticks)).toBe(90);
  });

  it("counts a silence of 1 s or more between voice as a long pause, and nothing before the first word or after the last", () => {
    // The e2e's microphone file: 1 s quiet, 2 s tone, 1.5 s silence, 2 s tone, 0.4 s silence, 2 s tone, then quiet.
    const s = startTake(START_POINT);
    feed(s, QUIET, 1);
    feed(s, LOUD, 2);
    feed(s, 0, 1.5);
    feed(s, LOUD, 2);
    feed(s, 0, 0.4);
    feed(s, LOUD, 2);
    feed(s, QUIET, 3);
    expect(s.pauses).toBe(1);
    expect(onlySilence(s)).toBe(false);
    expect(takeSeconds(s.ticks)).toBe(12);
  });

  it("counts exactly 1 s as a pause and 0.95 s as none", () => {
    const one = startTake(START_POINT);
    feed(one, QUIET, 0.5);
    feed(one, LOUD, 1);
    feed(one, QUIET, 1);
    feed(one, LOUD, 1);
    expect(one.pauses).toBe(1);
    const short = startTake(START_POINT);
    feed(short, QUIET, 0.5);
    feed(short, LOUD, 1);
    feed(short, QUIET, 0.95);
    feed(short, LOUD, 1);
    expect(short.pauses).toBe(0);
  });

  it("is only silence under 0.5 s of voice", () => {
    const s = startTake(START_POINT);
    feed(s, QUIET, 4);
    feed(s, LOUD, 0.45);
    feed(s, QUIET, 2);
    expect(onlySilence(s)).toBe(true);
    feed(s, LOUD, 0.05);
    expect(onlySilence(s)).toBe(false);
  });
});

describe("geometry", () => {
  it("draws six bands, rainbow-1 on top, each s × h thick", () => {
    const paths = bandPaths([{ x: 0, y: 50, s: 1 }, { x: 10, y: 50, s: 1 }], 7);
    expect(paths).toHaveLength(6);
    expect(paths[0]).toBe("M0.0 29.0L10.0 29.0L10.0 36.3L0.0 36.3Z");
    expect(paths[5].startsWith("M0.0 64.0")).toBe(true);
    expect(bandPaths([], 7)).toEqual(["", "", "", "", "", ""]);
  });

  it("cuts a result rainbow down to at most 240 points, keeping both ends", () => {
    const xs = Array.from({ length: 1800 }, (_, i) => i);
    const d = downsample(xs, 240);
    expect(d).toHaveLength(240);
    expect(d[0]).toBe(0);
    expect(d[239]).toBe(1799);
    expect(downsample([1, 2, 3], 240)).toEqual([1, 2, 3]);
    const pts = resultPoints(Array.from({ length: 1800 }, () => ({ h: 1, w: 0.5 })), 900);
    expect(pts).toHaveLength(240);
    expect(pts[0]).toEqual({ x: 0, y: 26, s: 0.5 });
    expect(pts[239].x).toBeCloseTo(900);
    expect(resultPaths([{ h: 0, w: 1 }], 380)).toHaveLength(6);
  });

  it("places the dino as the mock-up does, and tilts it back in a pause", () => {
    expect(dinoBox(1000, 500, false, 0)).toEqual({ width: 290, x: 360, y: 285 });
    expect(dinoBox(1000, 500, false, 1).y).toBeCloseTo(210);
    expect(dinoBox(360, 450, true, 0).width).toBeCloseTo(187.2);
    expect(dinoTilt(true, 0.2)).toBe(5);
    expect(dinoTilt(true, 0.5)).toBe(-2);
    expect(dinoTilt(false, 0.2)).toBe(-2);
  });

  it("starts the scene's rainbow at the jetpack nozzle", () => {
    const now = { h: 0.5, w: 1 };
    const history = Array.from({ length: 240 }, () => now);
    const top = scenePaths(1000, 500, false, now, history, 0)[0];
    const box = dinoBox(1000, 500, false, 0.5);
    const nx = box.x + box.width * 0.336;
    expect(top.startsWith(`M${nx.toFixed(1)} `)).toBe(true);
  });

  it("scrolls the hills, slower in a pause", () => {
    expect(hillShift(100)).toEqual({ far: -40, near: -100 });
    expect(hillShift(1120 + 10).near).toBeCloseTo(-10);
    expect(hillSpeed(true, 0.2)).toBeLessThan(hillSpeed(true, 0.5));
    expect(hillSpeed(false, 0.2)).toBe(hillSpeed(true, 0.5));
  });

  it("formats the clock", () => {
    expect(clock(0)).toBe("0:00");
    expect(clock(7.9)).toBe("0:07");
    expect(clock(90)).toBe("1:30");
  });
});
