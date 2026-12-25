/**
 * Keep Talking's flight maths (docs/decisions/0366): the noise floor, what counts as voice, the
 * owner's height and width table, long pauses, and the geometry of the rainbow and the dino, ported
 * from the mock-up (docs/design/keep-talking/mockup.html: `advance`, `drawScene`, `bands`,
 * `takeHtml`). Pure: no browser global is read here. The player feeds it one RMS reading per tick
 * and draws what it returns.
 */

/** 20 ticks a second (the mock-up's `STEP` of 0.05 s). */
export const TICK_MS = 50;
export const TICKS_PER_SECOND = 1000 / TICK_MS;
/** Up to 90 seconds to talk; the take stops by itself here. */
export const MAX_SECONDS = 90;
export const MAX_TICKS = MAX_SECONDS * TICKS_PER_SECOND;
/** The thinking countdown, in seconds. */
export const THINK_SECONDS = 15;

/** The noise floor is a mean over 0.5 s windows. */
export const FLOOR_TICKS = TICKS_PER_SECOND / 2;
/**
 * A tick is voice when its RMS is above `max(floor × NOISE_K, MIN_RMS)`. MIN_RMS is on the scale of
 * Web Audio's float samples (-1 to 1): a quiet room reads about 0.001 to 0.005 and speech near the
 * phone 0.02 and up (an assumption from the Web Audio range, checked only against the e2e's
 * generated tone and quiet, docs/decisions/0366 "Measured").
 */
export const NOISE_K = 2.5;
export const MIN_RMS = 0.01;
/**
 * The floor never rises above MAX_FLOOR, so the line never rises above MAX_FLOOR × NOISE_K = 0.015.
 * Without it a learner who speaks from the first tick sets the floor at their own voice and reads
 * as silence until a quieter 0.5 s comes (the "tick 0" test in flight.test.ts: 10 of 100 ticks
 * heard before the cap). 0.006 sits above the quiet room's 0.001 to 0.005 and keeps the line under
 * speech's 0.02, the same unmeasured Web Audio range as MIN_RMS (docs/decisions/0366 Decision 5).
 * The cost: a room louder than 0.015 reads as voice.
 */
export const MAX_FLOOR = 0.006;
/** The strength `v` reaches 1 at `(1 + VOICE_SPAN)` times the voice line. */
export const VOICE_SPAN = 3;
/** A long pause is a silent run of 1 s or more, with voice before and after it. */
export const PAUSE_TICKS = TICKS_PER_SECOND;
/** Under 0.5 s of voice in all is "only silence": no take is kept. */
export const MIN_VOICE_TICKS = TICKS_PER_SECOND / 2;
/** The scene's trail is the last 240 ticks; a result rainbow has at most 240 points. */
export const TRAIL_TICKS = 240;
export const RESULT_POINTS = 240;
/** The result rainbow's viewBox: 900 x 88 on the 2:1 scene, 380 x 88 at 640px or less. */
export const RESULT_WIDTH = { wide: 900, narrow: 380 } as const;
export const RESULT_HEIGHT = 88;
/** The jetpack nozzle, as a share of the dino image (owner's figure). */
export const NOZZLE = { x: 0.336, y: 0.368 } as const;

/** The root mean square of one analyser frame. */
export function rms(samples: ArrayLike<number>): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length);
}

/**
 * The noise floor: null until the first 0.5 s is measured, then the lowest 0.5 s mean so far,
 * never above MAX_FLOOR.
 */
export type Floor = { floor: number | null; recent: readonly number[] };
export const EMPTY_FLOOR: Floor = { floor: null, recent: [] };

/**
 * Add one reading. The floor starts as the mean of the first 0.5 s and drops to any later 0.5 s
 * mean that is lower (a rolling window, so every 0.5 s stretch counts, not only aligned ones). It is
 * capped at MAX_FLOOR, so a learner who starts talking at once is heard from the first tick.
 */
export function nextFloor(f: Floor, value: number): Floor {
  const recent = f.recent.length < FLOOR_TICKS ? [...f.recent, value] : [...f.recent.slice(1), value];
  if (recent.length < FLOOR_TICKS) return { floor: f.floor, recent };
  const mean = recent.reduce((a, b) => a + b, 0) / recent.length;
  return { floor: Math.min(f.floor ?? MAX_FLOOR, mean, MAX_FLOOR), recent };
}

/** The line a reading must pass to be voice. Before the first window is measured, MIN_RMS alone. */
export function voiceLine(floor: number | null): number {
  return Math.max((floor ?? 0) * NOISE_K, MIN_RMS);
}

/** 0 for silence; above the line it grows with the volume, up to 1. */
export function voiceStrength(value: number, line: number): number {
  if (!(value > line)) return 0;
  return Math.min(1, (value / line - 1) / VOICE_SPAN);
}

/** The dino's height (0 low, 1 high) and the rainbow's width (0 to 1), one pair per tick. */
export type FlightPoint = { h: number; w: number };

/** The mock-up's resting pair, so the first frame matches its idle. */
export const START_POINT: FlightPoint = { h: 0.6, w: 0.75 };

/**
 * One tick of the owner's table. While talking the height moves towards `0.72 + 0.28·sin(1.7t)`, in
 * silence towards 0.05, by 0.06 of the gap going up and 0.05 going down; the width moves towards
 * `0.55 + 0.45·v` while talking and 0.12 in silence, by 0.14 of the gap.
 */
export function stepFlight(p: FlightPoint, talking: boolean, v: number, t: number): FlightPoint {
  const targetH = talking ? 0.72 + 0.28 * Math.sin(1.7 * t) : 0.05;
  const targetW = talking ? 0.55 + 0.45 * v : 0.12;
  const rate = targetH > p.h ? 0.06 : 0.05;
  return { h: p.h + (targetH - p.h) * rate, w: p.w + (targetW - p.w) * 0.14 };
}

/** Outside a recording the dino idles as in the mock-up: a slow sway around 0.62 at a steady width. */
export function idleStep(p: FlightPoint, t: number): FlightPoint {
  const targetH = 0.62 + 0.14 * Math.sin(1.3 * t);
  const rate = targetH > p.h ? 0.06 : 0.05;
  return { h: p.h + (targetH - p.h) * rate, w: p.w + (0.55 + 0.45 * 0.8 - p.w) * 0.14 };
}

/** One take while it records. Mutated in place by `takeTick` (an array of up to 1,800 points). */
export type TakeState = {
  ticks: number;
  voiceTicks: number;
  /** Silent ticks since the last voice tick. */
  silentRun: number;
  /** Voice has been heard at least once, so a later silence can be a pause. */
  heard: boolean;
  pauses: number;
  floor: Floor;
  flight: FlightPoint;
  /** Every `{h, w}`, one per tick. */
  points: FlightPoint[];
  /** The last tick's strength, for the scene (0 in silence). */
  v: number;
};

export function startTake(flight: FlightPoint): TakeState {
  return { ticks: 0, voiceTicks: 0, silentRun: 0, heard: false, pauses: 0, floor: EMPTY_FLOOR, flight, points: [], v: 0 };
}

/**
 * Feed one reading, at time `t` in seconds (the sway's clock). Returns false once the take is full
 * (1,800 ticks, 90 s); further readings are ignored. A pause is counted when voice comes back after
 * a silent run of 1 s or more, so silence before the first word or after the last never counts.
 */
export function takeTick(s: TakeState, value: number, t: number): boolean {
  if (s.ticks >= MAX_TICKS) return false;
  const line = voiceLine(s.floor.floor);
  const v = voiceStrength(value, line);
  const talking = value > line;
  s.floor = nextFloor(s.floor, value);
  if (talking) {
    if (s.heard && s.silentRun >= PAUSE_TICKS) s.pauses += 1;
    s.heard = true;
    s.silentRun = 0;
    s.voiceTicks += 1;
  } else {
    s.silentRun += 1;
  }
  s.v = v;
  s.flight = stepFlight(s.flight, talking, v, t);
  s.points.push(s.flight);
  s.ticks += 1;
  return s.ticks < MAX_TICKS;
}

/** Under 0.5 s of voice in total. */
export function onlySilence(s: Pick<TakeState, "voiceTicks">): boolean {
  return s.voiceTicks < MIN_VOICE_TICKS;
}

/** The take's length in whole seconds, as the facts line shows it. */
export function takeSeconds(ticks: number): number {
  return Math.round(ticks / TICKS_PER_SECOND);
}

/** `m:ss`, the recording clock. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** A point of a rainbow: where its middle is, and how full the voice is there (0 to 1). */
export type BandPoint = { x: number; y: number; s: number };

const f1 = (n: number) => n.toFixed(1);

/**
 * The mock-up's `bands`: six coloured bands along the points, stacked around the middle line, each
 * `s × h` thick, so a thin part of the rainbow is a quiet part of the take. One path per colour,
 * rainbow-1 on top.
 */
export function bandPaths(pts: readonly BandPoint[], h: number): string[] {
  if (pts.length === 0) return Array.from({ length: 6 }, () => "");
  return Array.from({ length: 6 }, (_, i) => {
    const edge = (k: number) => pts.map((p) => `${f1(p.x)} ${f1(p.y + (i + k - 3) * p.s * h)}`);
    return `M${edge(0).join("L")}L${edge(1.04).reverse().join("L")}Z`;
  });
}

/** At most `max` items, evenly spread, keeping the first and the last. */
export function downsample<T>(xs: readonly T[], max: number): T[] {
  if (xs.length <= max) return [...xs];
  if (max <= 1) return xs.length ? [xs[xs.length - 1]] : [];
  return Array.from({ length: max }, (_, k) => xs[Math.round((k * (xs.length - 1)) / (max - 1))]);
}

/** A take's rainbow on the result screen (the mock-up's `takeHtml`), in a `width` x 88 viewBox. */
export function resultPoints(points: readonly FlightPoint[], width: number): BandPoint[] {
  const p = downsample(points, RESULT_POINTS);
  return p.map((v, k) => ({ x: (k / Math.max(1, p.length - 1)) * width, y: 26 + (1 - v.h) * 44, s: v.w }));
}

/** The six band paths of a take's result rainbow; band thickness 7, as in the mock-up. */
export function resultPaths(points: readonly FlightPoint[], width: number): string[] {
  return bandPaths(resultPoints(points, width), 7);
}

/** Where the dino is drawn in a W x H scene (the mock-up's `drawScene`), in px. */
export function dinoBox(W: number, H: number, narrow: boolean, h: number): { width: number; x: number; y: number } {
  const width = W * (narrow ? 0.52 : 0.29);
  const lo = H * (narrow ? 0.56 : 0.57);
  const hi = H * (narrow ? 0.4 : 0.42);
  return { width, x: W * (narrow ? 0.34 : 0.36), y: lo - (lo - hi) * h };
}

/** The dino leans back 5° when the rainbow is thin during a recording, else forward 2°. */
export function dinoTilt(recording: boolean, w: number): number {
  return recording && w < 0.3 ? 5 : -2;
}

/**
 * The scene's rainbow: from the jetpack nozzle to the left, one step per tick back through
 * `history` (newest first, up to 240), shifted by `frac` of a step between ticks. The first few
 * ticks fan out from the nozzle, as in the mock-up. Returns the six band paths.
 */
export function scenePaths(W: number, H: number, narrow: boolean, now: FlightPoint, history: readonly FlightPoint[], frac: number): string[] {
  const box = dinoBox(W, H, narrow, now.h);
  const nx = box.x + box.width * NOZZLE.x;
  const ny = ((box.width * 2) / 3) * NOZZLE.y;
  const y = (h: number) => dinoBox(W, H, narrow, h).y + ny;
  const step = W * (narrow ? 0.011 : 0.0066);
  const pts: BandPoint[] = [{ x: nx, y: y(now.h), s: now.w * 0.35 }];
  for (let i = 0; i < history.length && i < TRAIL_TICKS; i++) {
    const x = nx - (i + frac) * step;
    pts.push({ x, y: y(history[i].h), s: history[i].w * Math.min(1, 0.35 + i / 14) });
    if (x < -step * 2) break;
  }
  return bandPaths(pts, narrow ? 7 : W * 0.0095);
}

/** How far the two hills have scrolled, for a run distance (the mock-up's `run`). */
export function hillShift(run: number): { far: number; near: number } {
  return { far: -((run * 0.4) % 1120), near: -(run % 1120) };
}

/** Hill speed, in viewBox units a second: slower while the learner pauses during a recording. */
export function hillSpeed(recording: boolean, w: number): number {
  return recording && w < 0.3 ? 12 : 45;
}
