/**
 * PLAY-027 (docs/decisions/0310 Decision 1) — when an audio clip counts as
 * listened. Pure, so the rule is tested apart from the `<audio>` element.
 *
 * - The share of the clip actually played: the sum of the `audio.played`
 *   ranges, which grow only while the clip plays, so dragging the slider to
 *   the end adds nothing.
 * - A clip under `SHORT_CLIP_SECONDS`, or one whose length the browser does
 *   not report (NaN, Infinity), counts on `ended`.
 */

/** 80% of a clip's length must have been played (0310 Decision 1). */
export const LISTEN_FRACTION = 0.8;

/** Below this length (seconds) a clip counts on `ended` alone. */
export const SHORT_CLIP_SECONDS = 10;

/** The part of `TimeRanges` this reads, so tests can pass plain ranges. */
export interface PlayedRanges {
  readonly length: number;
  start(index: number): number;
  end(index: number): number;
}

/** Seconds actually played: the sum of the ranges' lengths. */
export function playedSeconds(played: PlayedRanges): number {
  let sum = 0;
  for (let i = 0; i < played.length; i++) sum += Math.max(0, played.end(i) - played.start(i));
  return sum;
}

/** Whether the clip counts as listened. `ended` is true from the `ended`
 * event on. */
export function countsAsListened(state: { played: PlayedRanges; duration: number; ended: boolean }): boolean {
  const { duration } = state;
  if (!Number.isFinite(duration) || duration < SHORT_CLIP_SECONDS) return state.ended;
  return playedSeconds(state.played) >= LISTEN_FRACTION * duration;
}
