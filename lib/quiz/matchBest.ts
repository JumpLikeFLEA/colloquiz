/**
 * VOC-010 (docs/decisions/0344) — Match's personal best per course filter, in this browser only
 * (0331 input 9, no schema, no leaderboard). The ANON-002 posture of attemptStore.ts: versioned,
 * every access guarded, and a blocked, full or corrupted store degrades to "no best yet"; playing
 * never fails on it.
 */
export const MATCH_BEST_KEY = "alliengll.quiz.matchBest.v1";
const SCHEMA_VERSION = 1;
const MAX_FILTERS = 100;

export interface BestBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** The store's key for a course filter: the course id, or `all`. */
export const bestFilterKey = (courseId: string | null): string => courseId ?? "all";

/** The bests stored, filter key to milliseconds. Never throws: anything unreadable is empty, a bad entry is skipped. */
export function parseBests(raw: string | null): Record<string, number> {
  if (raw === null) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return {};
    const p = parsed as { version?: unknown; best?: unknown };
    if (p.version !== SCHEMA_VERSION || typeof p.best !== "object" || p.best === null || Array.isArray(p.best)) return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(p.best)) if (typeof v === "number" && Number.isFinite(v) && v > 0) out[k] = v;
    return out;
  } catch {
    return {};
  }
}

function defaultBackend(): BestBackend | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

/** This filter's best in milliseconds, or null. Never throws. */
export function readBest(courseId: string | null, backend: BestBackend | null = defaultBackend()): number | null {
  if (!backend) return null;
  try {
    return parseBests(backend.getItem(MATCH_BEST_KEY))[bestFilterKey(courseId)] ?? null;
  } catch {
    return null;
  }
}

/**
 * Records `ms` when it beats this filter's best (or there is none) and says whether it did. A tie is
 * not a new best. A store that cannot be written reports false: the screen never claims a best that
 * was not kept. Never throws.
 */
export function recordBest(courseId: string | null, ms: number, backend: BestBackend | null = defaultBackend()): boolean {
  if (!backend || !Number.isFinite(ms) || ms <= 0) return false;
  try {
    const bests = parseBests(backend.getItem(MATCH_BEST_KEY));
    const key = bestFilterKey(courseId);
    if (key in bests && bests[key] <= ms) return false;
    const next = { ...bests, [key]: ms };
    // The cap keeps the store small if a learner has many courses; the oldest keys go first.
    const keys = Object.keys(next);
    for (const k of keys.slice(0, Math.max(0, keys.length - MAX_FILTERS))) delete next[k];
    backend.setItem(MATCH_BEST_KEY, JSON.stringify({ version: SCHEMA_VERSION, best: next }));
    return true;
  } catch {
    return false;
  }
}
