import { describe, expect, it } from "vitest";
import {
  DINO_X,
  HESITATIONS,
  JUMP_SPEED,
  MAX_DT,
  MAX_SPEED,
  SILENCES,
  START_SPEED,
  hesitationWidth,
  hitsObstacle,
  jump,
  pickupLabels,
  pickupWidth,
  random,
  readyState,
  startRun,
  step,
  touchesPickup,
  type GameState,
} from "./engine";

const WIDTH = 1000;
const LABELS = ["No way!", "And you?"];

/** Runs `frames` frames of MAX_DT, jumping whenever `press` says so; stops at game over. */
function run(state: GameState, frames: number, press: (g: GameState) => boolean = () => false, labels = LABELS): GameState {
  let g = state;
  for (let i = 0; i < frames && g.mode === "run"; i++) {
    if (press(g)) g = jump(g);
    g = step(g, MAX_DT, WIDTH, labels);
  }
  return g;
}

describe("random", () => {
  it("is deterministic and stays in [0, 1)", () => {
    let a = 42;
    let b = 42;
    for (let i = 0; i < 1000; i++) {
      const [va, na] = random(a);
      const [vb, nb] = random(b);
      expect(va).toBe(vb);
      expect(va).toBeGreaterThanOrEqual(0);
      expect(va).toBeLessThan(1);
      a = na;
      b = nb;
    }
  });
});

describe("pickupLabels", () => {
  it("trims, drops empty, too long and repeated labels", () => {
    expect(pickupLabels([" No way! ", "", "No way!", "x".repeat(24), "y".repeat(25)])).toEqual(["No way!", "x".repeat(24)]);
  });
  it("is empty for an empty pool", () => {
    expect(pickupLabels([])).toEqual([]);
  });
});

describe("widths", () => {
  it("follow the text", () => {
    expect(hesitationWidth("ээ…")).toBe(30 + 3 * 12);
    expect(pickupWidth("No way!")).toBe(34 + 7 * 10);
  });
});

describe("ready and start", () => {
  it("does nothing before a run", () => {
    const g = readyState(1);
    expect(step(g, MAX_DT, WIDTH, LABELS)).toBe(g);
    expect(jump(g)).toBe(g);
  });
  it("starts a run with the dino on the floor and no items", () => {
    const g = startRun(7);
    expect(g).toMatchObject({ mode: "run", y: 0, vy: 0, speed: START_SPEED, score: 0, passed: 0, obstacles: [], pickups: [] });
  });
});

describe("jump", () => {
  it("leaves the floor, peaks near v²/2g and lands", () => {
    let g = jump(startRun(1));
    expect(g.vy).toBe(JUMP_SPEED);
    let peak = 0;
    let frames = 0;
    // Too few frames for the first obstacle (0.9 s) to arrive at the dino.
    do {
      g = step(g, MAX_DT, WIDTH, LABELS);
      peak = Math.max(peak, g.y);
      frames++;
    } while (g.y > 0 && frames < 100);
    expect(g.y).toBe(0);
    expect(g.vy).toBe(0);
    expect(peak).toBeGreaterThan(140);
    expect(peak).toBeLessThan(JUMP_SPEED ** 2 / (2 * 2600) + 1);
    expect(frames * MAX_DT).toBeGreaterThan(0.6);
    expect(frames * MAX_DT).toBeLessThan(0.75);
  });
  it("does not jump again in the air", () => {
    const g = step(jump(startRun(1)), MAX_DT, WIDTH, LABELS);
    expect(jump(g)).toBe(g);
  });
});

describe("step", () => {
  it("does not change its input", () => {
    const g = run(startRun(3), 60);
    const copy = structuredClone(g);
    step(g, MAX_DT, WIDTH, LABELS);
    expect(g).toEqual(copy);
  });
  it("caps a long frame", () => {
    const g = step(startRun(3), 5, WIDTH, LABELS);
    expect(g.t).toBeCloseTo(MAX_DT, 10);
  });
  it("speeds up to the cap", () => {
    expect(step({ ...startRun(1), t: 1000 }, MAX_DT, WIDTH, LABELS).speed).toBe(MAX_SPEED);
    expect(step(startRun(1), MAX_DT, WIDTH, LABELS).speed).toBeCloseTo(START_SPEED + MAX_DT * 11, 6);
  });
  it("is reproducible from the seed", () => {
    const jumpOften = (g: GameState) => g.obstacles.some((o) => o.x - DINO_X < 90 && o.x > DINO_X);
    const a = run(startRun(99), 900, jumpOften);
    const b = run(startRun(99), 900, jumpOften);
    expect(a).toEqual(b);
  });
  it("spawns the first obstacle at 0.9 s just off the right edge, from the lists", () => {
    const g = run(startRun(5), Math.ceil(0.9 / MAX_DT));
    expect(g.obstacles).toHaveLength(1);
    const o = g.obstacles[0];
    expect(o.x).toBeGreaterThan(WIDTH);
    if (o.quiet) expect(SILENCES.map((s) => s.label)).toContain(o.label);
    else expect(HESITATIONS as readonly string[]).toContain(o.label);
  });
  it("mixes pauses and hesitations, about 35% pauses", () => {
    let quiet = 0;
    let total = 0;
    for (let seed = 0; seed < 400; seed++) {
      const g = run(startRun(seed), Math.ceil(0.9 / MAX_DT));
      total++;
      if (g.obstacles[0].quiet) quiet++;
    }
    expect(quiet / total).toBeGreaterThan(0.25);
    expect(quiet / total).toBeLessThan(0.45);
  });
  it("drops pickups from the labels at a reachable height, and none with no labels", () => {
    const g = run(startRun(5), Math.ceil(1.8 / MAX_DT));
    expect(g.pickups).toHaveLength(1);
    expect(LABELS).toContain(g.pickups[0].label);
    expect(g.pickups[0].y).toBeGreaterThanOrEqual(150);
    expect(g.pickups[0].y).toBeLessThan(190);
    expect(run(startRun(5), Math.ceil(1.8 / MAX_DT), () => false, []).pickups).toHaveLength(0);
  });
  it("ends the run when the dino stays on the floor", () => {
    const g = run(startRun(11), 600);
    expect(g.mode).toBe("over");
    expect(g.passed).toBe(0);
  });
  it("counts obstacles passed when the dino jumps them", () => {
    // Jump when the nearest obstacle is just ahead; a perfect player clears several.
    const press = (g: GameState) => g.obstacles.some((o) => !o.passed && o.x > DINO_X + 60 && o.x < DINO_X + 60 + g.speed * 0.12);
    const g = run(startRun(11), 600, press);
    expect(g.passed).toBeGreaterThan(3);
  });
});

describe("collision", () => {
  it("hits an obstacle on the floor and clears it above 30 px", () => {
    const o = { x: DINO_X + 20, w: 60 };
    expect(hitsObstacle(o, 0)).toBe(true);
    expect(hitsObstacle(o, 29)).toBe(true);
    expect(hitsObstacle(o, 31)).toBe(false);
  });
  it("misses an obstacle behind or ahead of the dino", () => {
    expect(hitsObstacle({ x: DINO_X + 200, w: 60 }, 0)).toBe(false);
    expect(hitsObstacle({ x: 0, w: 60 }, 0)).toBe(false);
  });
  it("collects a pickup only at the right height", () => {
    const p = { x: DINO_X + 20, w: 80, y: 160 };
    expect(touchesPickup(p, 0)).toBe(false);
    expect(touchesPickup(p, 150)).toBe(true);
    expect(touchesPickup(p, 400)).toBe(false);
  });
  it("scores a pickup the dino jumps into, with a pop", () => {
    const start: GameState = {
      ...startRun(1),
      y: 140,
      vy: 0,
      nextObstacle: 99,
      nextPickup: 99,
      pickups: [{ kind: "pickup", id: 1, x: DINO_X + 30, w: 80, y: 160, label: "No way!" }],
    };
    const g = step(start, MAX_DT, WIDTH, LABELS);
    expect(g.score).toBe(1);
    expect(g.pickups).toHaveLength(0);
    expect(g.pops).toEqual([expect.objectContaining({ label: "No way!", y: 190 })]);
  });
});
