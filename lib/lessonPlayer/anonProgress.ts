import type { AttemptsByLessonSlug, LessonAttemptSummary } from "../coursePageProgress";
import { ATTEMPT_STORAGE_KEY, type StoredAttempt } from "./attemptStore";
import type { AnonListen } from "./anonListens";
import { OPENS_STORAGE_KEY, parseOpens } from "./anonOpens";
import { bestPercentForVersion } from "./previousBest";

/**
 * PROG-003 (docs/decisions/0179) — what the course page knows about an
 * anonymous visitor, from the browser's own stores, in the shape the signed-in
 * path gets from `get_course_attempt_summary`, so `lessonRowProgress`,
 * `pickContinueLesson` and the rest are shared rather than copied.
 *
 * It restates 0143 for local data: a lesson with exercises is complete when
 * every exercise has a stored attempt for its CURRENT published version (the
 * count is `itemCount`, the page's `published_item_count`); a lesson with none
 * is complete when its version was opened here. A republish therefore resets
 * an anonymous visitor's lesson, which the server path does not: accepted,
 * the local store keeps no document to count against.
 *
 * PLAY-027 (docs/decisions/0310 Decision 4, migration 128): every clip is a
 * required step too. A lesson is complete when every exercise has an attempt
 * AND as many of its clips as `audioCount` (the page's
 * `published_audio_count`) were listened here; a lesson with neither is
 * complete on open. As on the server (`get_course_attempt_summary`, migration
 * 135, PROG-027, docs/decisions/0330), a lesson appears once it is complete,
 * has an exercise answered, or has a clip of its current version heard: a
 * row means "started". `exercisesAnswered` / `exercisesTotal` count
 * exercises only.
 */

export type AnonLesson = { slug: string; versionId: string; itemCount: number; audioCount: number };

export function anonAttemptSummary(
  lessons: readonly AnonLesson[],
  attempts: readonly StoredAttempt[],
  opens: readonly string[],
  listens: readonly AnonListen[],
): AttemptsByLessonSlug {
  const out: Record<string, LessonAttemptSummary> = {};
  for (const l of lessons) {
    const heard = new Set<string>();
    for (const x of listens) if (x.lessonVersionId === l.versionId) heard.add(x.blockId);
    const clipsDone = heard.size >= l.audioCount;
    if (l.itemCount === 0) {
      const complete = l.audioCount === 0 ? opens.includes(l.versionId) : clipsDone;
      if (complete || heard.size > 0) {
        out[l.slug] = { bestPercent: null, complete, exercisesAnswered: 0, exercisesTotal: 0 };
      }
      continue;
    }
    const blocks = new Set<string>();
    for (const a of attempts) if (a.lessonVersionId === l.versionId) blocks.add(a.blockId);
    if (blocks.size === 0 && heard.size === 0) continue;
    const complete = blocks.size >= l.itemCount && clipsDone;
    out[l.slug] = {
      bestPercent: complete ? bestPercentForVersion(attempts, l.versionId) : null,
      complete,
      exercisesAnswered: Math.min(blocks.size, l.itemCount),
      exercisesTotal: l.itemCount,
    };
  }
  return out;
}

/** The lesson whose version was opened most recently here, or null. */
export function anonLastOpenedSlug(lessons: readonly AnonLesson[], opens: readonly string[]): string | null {
  for (let i = opens.length - 1; i >= 0; i--) {
    const hit = lessons.find((l) => l.versionId === opens[i]);
    if (hit) return hit.slug;
  }
  return null;
}

const SEP = "\u0000";

/** `alliengll.listens.v1` (anonListens.ts), read here with a copy of its
 * parse rather than an import: anonListens.ts then stays out of the lesson
 * sidebar's chunk, which loads with the lesson (PLAY-027, 0312).
 * `anonProgress.test.ts` checks the copy agrees with `parseListens`. */
export const LISTENS_KEY = "alliengll.listens.v1";
export function parseListenPairs(raw: string | null): AnonListen[] {
  try {
    const p = JSON.parse(raw ?? "null") as { version?: unknown; listens?: unknown } | null;
    if (p?.version !== 1 || !Array.isArray(p.listens)) return [];
    return (p.listens as Partial<AnonListen>[]).filter(
      (l): l is AnonListen => typeof l?.lessonVersionId === "string" && typeof l.blockId === "string" && !!l.lessonVersionId && !!l.blockId,
    );
  } catch {
    return [];
  }
}

/** The three stores' raw strings (attempts, opens, listens) joined into one
 * primitive, which is what `useSyncExternalStore` needs for a snapshot that
 * is stable between reads. */
export function anonStoreSnapshot(read: (key: string) => string | null): string {
  return [ATTEMPT_STORAGE_KEY, OPENS_STORAGE_KEY, LISTENS_KEY].map((k) => read(k) ?? "").join(SEP);
}

export function parseAnonSnapshot(snapshot: string): { attempts: StoredAttempt[]; opens: string[]; listens: AnonListen[] } {
  const [attemptsRaw, opensRaw, listensRaw] = snapshot.split(SEP);
  return {
    attempts: parseAttempts(attemptsRaw || null),
    opens: parseOpens(opensRaw || null),
    listens: parseListenPairs(listensRaw || null),
  };
}

function parseAttempts(raw: string | null): StoredAttempt[] {
  if (raw === null) return [];
  try {
    const parsed = JSON.parse(raw) as { version?: unknown; attempts?: unknown } | null;
    if (parsed?.version !== 1 || !Array.isArray(parsed.attempts)) return [];
    return parsed.attempts.filter(
      (a): a is StoredAttempt =>
        typeof a === "object" &&
        a !== null &&
        typeof (a as StoredAttempt).lessonVersionId === "string" &&
        typeof (a as StoredAttempt).blockId === "string" &&
        typeof (a as StoredAttempt).earned === "number" &&
        typeof (a as StoredAttempt).possible === "number",
    );
  } catch {
    return [];
  }
}
