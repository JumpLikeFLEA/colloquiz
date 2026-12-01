/**
 * The secret dino game's rules (docs/decisions/0278): a side-runner where the dino jumps
 * over hesitations ("ээ…", "м-м-м…") and pauses ("…") and collects English phrases from the
 * courses. Pure and seeded, so a run is reproducible in a test: the page owns the clock and
 * the drawing, this module owns everything that moves.
 *
 * Units are CSS pixels and seconds, measured from the field's left edge and from its floor
 * (`GROUND` above the field's bottom). The numbers are the owner's prototype's
 * (`docs/design/alina-cher/Game.dc.html`): gravity, jump, the speed curve, the spawn gaps,
 * the item widths and the hit boxes. Its `Math.random()` is a seeded generator here.
 */

/** The floor line, above the field's bottom edge. */
export const GROUND = 40;
/** The dino's box: left edge, width, height. */
export const DINO_X = 70;
export const DINO_W = 110;
export const DINO_H = 66;
export const GRAVITY = 2600;
export const JUMP_SPEED = 900;
/** Speed starts here and grows by `SPEED_GAIN` a second up to `MAX_SPEED`. */
export const START_SPEED = 340;
export const SPEED_GAIN = 11;
export const MAX_SPEED = 820;
/** A frame longer than this (a stall, a hidden tab coming back) is stepped as this long. */
export const MAX_DT = 0.033;
/** An obstacle's and a pickup's height. */
export const OBSTACLE_H = 42;
export const PICKUP_H = 40;
/** A "+1" pop floats this long. */
export const POP_SECONDS = 0.9;
/** The chance that the next obstacle is a pause rather than a hesitation. */
export const SILENCE_CHANCE = 0.35;

/** Hesitations, Russian in both languages (owner, 2026-12-01). */
export const HESITATIONS = ["ээ…", "м-м-м…", "эм…", "ну…", "а-а-а…"] as const;
/** Pauses, each with its own width. */
export const SILENCES = [
  { label: "…", w: 64 },
  { label: "……", w: 104 },
  { label: "………", w: 144 },
] as const;
/** A pickup label longer than this is left out of the game (the chip label limit, 0277). */
export const MAX_PICKUP_LENGTH = 24;

export type Obstacle = { kind: "obstacle"; id: number; x: number; w: number; label: string; quiet: boolean; passed: boolean };
/** `y` is the pickup's bottom edge above the field's bottom. */
export type Pickup = { kind: "pickup"; id: number; x: number; w: number; y: number; label: string };
export type Pop = { id: number; x: number; y: number; label: string; age: number };

export type Mode = "ready" | "run" | "over";

export type GameState = {
  mode: Mode;
  /** The dino's height above the floor, and its vertical speed. */
  y: number;
  vy: number;
  speed: number;
  /** Seconds since the run started. */
  t: number;
  /** Phrases collected, obstacles passed. */
  score: number;
  passed: number;
  /** The ground's dash offset, 0–40. */
  ground: number;
  /** Seconds until the next obstacle and the next pickup. */
  nextObstacle: number;
  nextPickup: number;
  obstacles: Obstacle[];
  pickups: Pickup[];
  pops: Pop[];
  /** The last id handed out, and the generator's state. */
  uid: number;
  rng: number;
};

/** mulberry32, one step: the value in [0, 1) and the next state (the generator in pool.ts, kept stateless here). */
export function random(state: number): [number, number] {
  const a = (state + 0x6d2b79f5) >>> 0;
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4_294_967_296, a];
}

/** A hesitation's width follows its text (the prototype's rule). */
export function hesitationWidth(label: string): number {
  return 30 + label.length * 12;
}

/** A pickup's width follows its text: the display face is wide, so ~10 px a character. */
export function pickupWidth(label: string): number {
  return 34 + label.length * 10;
}

/** The labels a run can drop: distinct, trimmed, non-empty and no longer than the chip limit. */
export function pickupLabels(chips: readonly string[]): string[] {
  const out: string[] = [];
  for (const raw of chips) {
    const label = raw.trim();
    if (label.length > 0 && label.length <= MAX_PICKUP_LENGTH && !out.includes(label)) out.push(label);
  }
  return out;
}

/** A field before the first run: the dino on the floor, nothing moving. */
export function readyState(seed: number): GameState {
  return {
    mode: "ready",
    y: 0,
    vy: 0,
    speed: START_SPEED,
    t: 0,
    score: 0,
    passed: 0,
    ground: 0,
    nextObstacle: 0.9,
    nextPickup: 1.8,
    obstacles: [],
    pickups: [],
    pops: [],
    uid: 0,
    rng: seed >>> 0,
  };
}

/** A new run: everything reset, the first obstacle in 0.9 s and the first pickup in 1.8 s. */
export function startRun(seed: number): GameState {
  return { ...readyState(seed), mode: "run" };
}

/** A press: jumps when running and on the floor; anything else is ignored (the page starts runs). */
export function jump(state: GameState): GameState {
  if (state.mode !== "run" || state.y > 0 || state.vy > 0) return state;
  return { ...state, vy: JUMP_SPEED };
}

/** The dino's hit box, from its floor height: inset like the prototype's. */
export function dinoBox(y: number): { left: number; right: number; bottom: number; top: number } {
  return { left: DINO_X + 14, right: DINO_X + DINO_W * 0.78, bottom: GROUND + y + 4, top: GROUND + y + DINO_H * 0.82 };
}

/** Whether the dino at height `y` runs into this obstacle (8 px of give on each side; clear above 30 px). */
export function hitsObstacle(o: Pick<Obstacle, "x" | "w">, y: number): boolean {
  const d = dinoBox(y);
  return o.x + 8 < d.right && o.x + o.w - 8 > d.left && d.bottom < GROUND + 34;
}

/** Whether the dino at height `y` touches this pickup. */
export function touchesPickup(p: Pick<Pickup, "x" | "w" | "y">, y: number): boolean {
  const d = dinoBox(y);
  return p.x < d.right && p.x + p.w > d.left && d.top > p.y && d.bottom < p.y + PICKUP_H;
}

/**
 * One frame of `dt` seconds on a field `width` px wide. Returns a new state (the input is not
 * changed). Outside a run it returns the state as it is. A collision ends the run in the same
 * frame; the page reads `mode === "over"` and the final `score`.
 */
export function step(state: GameState, dtSeconds: number, width: number, labels: readonly string[]): GameState {
  if (state.mode !== "run") return state;
  const dt = Math.max(0, Math.min(MAX_DT, dtSeconds));
  let rng = state.rng;
  const draw = () => {
    const [value, next] = random(rng);
    rng = next;
    return value;
  };
  const between = (a: number, b: number) => a + draw() * (b - a);
  const pick = <T,>(items: readonly T[]): T => items[Math.min(items.length - 1, Math.floor(draw() * items.length))];

  let uid = state.uid;
  const t = state.t + dt;
  const speed = Math.min(MAX_SPEED, START_SPEED + t * SPEED_GAIN);

  let y = state.y;
  let vy = state.vy;
  if (y > 0 || vy > 0) {
    vy -= GRAVITY * dt;
    y += vy * dt;
    if (y <= 0) {
      y = 0;
      vy = 0;
    }
  }

  const obstacles = state.obstacles.map((o) => ({ ...o }));
  const pickups = state.pickups.map((p) => ({ ...p }));

  let nextObstacle = state.nextObstacle - dt;
  if (nextObstacle <= 0) {
    if (draw() < SILENCE_CHANCE) {
      const s = pick(SILENCES);
      obstacles.push({ kind: "obstacle", id: ++uid, x: width + 20, w: s.w, label: s.label, quiet: true, passed: false });
    } else {
      const label = pick(HESITATIONS);
      obstacles.push({ kind: "obstacle", id: ++uid, x: width + 20, w: hesitationWidth(label), label, quiet: false, passed: false });
    }
    nextObstacle = between(1.05, 2.0);
  }

  let nextPickup = state.nextPickup - dt;
  if (nextPickup <= 0) {
    if (labels.length > 0) {
      const label = pick(labels);
      pickups.push({ kind: "pickup", id: ++uid, x: width + 20, w: pickupWidth(label), y: between(150, 190), label });
    }
    nextPickup = between(1.4, 2.8);
  }

  const left = dinoBox(y).left;
  let passed = state.passed;
  let dead = false;
  const keptObstacles: Obstacle[] = [];
  for (const o of obstacles) {
    o.x -= speed * dt;
    if (o.x + o.w < -40) continue;
    if (!o.passed && o.x + o.w < left) {
      o.passed = true;
      passed++;
    }
    if (hitsObstacle(o, y)) dead = true;
    keptObstacles.push(o);
  }

  let score = state.score;
  const pops = state.pops.map((p) => ({ ...p, age: p.age + dt })).filter((p) => p.age < POP_SECONDS);
  const keptPickups: Pickup[] = [];
  for (const p of pickups) {
    p.x -= speed * dt;
    if (p.x + p.w < -40) continue;
    if (touchesPickup(p, y)) {
      score++;
      pops.push({ id: p.id, x: p.x, y: p.y + 30, label: p.label, age: 0 });
      continue;
    }
    keptPickups.push(p);
  }

  return {
    mode: dead ? "over" : "run",
    y,
    vy,
    speed,
    t,
    score,
    passed,
    ground: (state.ground + speed * dt) % 40,
    nextObstacle,
    nextPickup,
    obstacles: keptObstacles,
    pickups: keptPickups,
    pops,
    uid,
    rng,
  };
}
