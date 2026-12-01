import type { CoursePhrase } from "./phrases";

/**
 * The phrase pool behind the landing's talking dino and the dino game
 * (docs/decisions/0277): every signature phrase of the listed courses, each with the
 * course it leads to. Pure, so the order is testable and the server and the browser
 * render the same first phrase (the server computes the order and hands it down).
 */

export type PoolPhrase = {
  /** Stable key: `<courseSlug>#<position>`. */
  id: string;
  text: string;
  /** The chip's text: the label when the author gave one, else the phrase. */
  chip: string;
  courseSlug: string;
};

/** Chips shown above the stage when the pool is larger than this. */
export const MAX_CHIPS = 8;

/** Days since the Unix epoch, UTC: the seed that changes the order once a day. */
export function daySeed(now: Date): number {
  return Math.floor(now.getTime() / 86_400_000);
}

/** mulberry32: a small deterministic generator, enough for a shuffle. */
function generator(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function shuffled<T>(items: readonly T[], next: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * The rotation order: courses shuffled by the seed, each course's phrases in its
 * authored order but starting at a seeded point, then taken one per course in turn
 * so two phrases of the same course never follow each other while another course
 * still has phrases left. Courses without phrases are skipped.
 */
export function phraseRotation(
  courses: readonly { slug: string; phrases: readonly CoursePhrase[] }[],
  seed: number,
): PoolPhrase[] {
  const next = generator(seed);
  const queues = shuffled(
    courses.filter((c) => c.phrases.length > 0),
    next,
  ).map((c) => {
    const ordered = [...c.phrases].sort((a, b) => a.position - b.position);
    const start = Math.floor(next() * ordered.length);
    return [...ordered.slice(start), ...ordered.slice(0, start)].map(
      (p): PoolPhrase => ({
        id: `${c.slug}#${p.position}`,
        text: p.text,
        chip: p.chipLabel ?? p.text,
        courseSlug: c.slug,
      }),
    );
  });

  const order: PoolPhrase[] = [];
  for (let round = 0; queues.some((q) => round < q.length); round++) {
    for (const q of queues) if (round < q.length) order.push(q[round]);
  }
  return order;
}

/** The chips: the first `MAX_CHIPS` phrases of the rotation, so a chip is always one the dino says. */
export function phraseChips(rotation: readonly PoolPhrase[]): PoolPhrase[] {
  return rotation.slice(0, MAX_CHIPS);
}
