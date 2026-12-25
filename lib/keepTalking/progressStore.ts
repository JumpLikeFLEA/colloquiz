import { isKtLevel, isKtType, KT_LEVELS, type KtLevel, type KtQuestion } from "./levels";
import type { LevelProgress } from "./picker";

/**
 * What Keep Talking keeps on the device (docs/decisions/0366): one localStorage key per user id,
 * holding the last level picked and, per level, the used list and the last question given. Nothing
 * is kept in the account. Pure apart from the injected storage; every failure falls back:
 *  - an unknown id (a question removed from the list) is dropped;
 *  - an unreadable value starts fresh;
 *  - a storage that throws (Safari's private mode, a blocked site) leaves the game in memory only.
 */

export type KtProgress = { level: KtLevel | null; perLevel: Partial<Record<KtLevel, LevelProgress>> };

export const EMPTY_PROGRESS: KtProgress = { level: null, perLevel: {} };

/** The key, per user, so two accounts on one browser keep their own lists. */
export function progressKey(userId: string): string {
  return `keep-talking:v1:${userId}`;
}

type Known = ReadonlyMap<string, Pick<KtQuestion, "level" | "type">>;

/** Index a question list by id, for `parseProgress`. */
export function knownQuestions(questions: readonly KtQuestion[]): Known {
  return new Map(questions.map((q) => [q.id, q]));
}

function obj(x: unknown): Record<string, unknown> | null {
  return x !== null && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : null;
}

function parseLevel(raw: unknown, level: KtLevel, known: Known): LevelProgress | null {
  const r = obj(raw);
  if (!r) return null;
  const used = Array.isArray(r.used)
    ? [...new Set(r.used.filter((id): id is string => typeof id === "string" && known.get(id)?.level === level))]
    : [];
  const lastKnown = typeof r.lastId === "string" ? known.get(r.lastId) : undefined;
  const lastId = lastKnown?.level === level ? (r.lastId as string) : null;
  // The last type follows the last id, so a dropped id never leaves a stale type behind.
  const lastType = lastId !== null && lastKnown && isKtType(lastKnown.type) ? lastKnown.type : null;
  return { used, lastId, lastType };
}

/** The stored value, read leniently: anything unreadable becomes the empty progress. */
export function parseProgress(raw: string | null, known: Known): KtProgress {
  if (!raw) return EMPTY_PROGRESS;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return EMPTY_PROGRESS;
  }
  const r = obj(data);
  if (!r) return EMPTY_PROGRESS;
  const perLevel: Partial<Record<KtLevel, LevelProgress>> = {};
  const levels = obj(r.perLevel);
  if (levels) {
    for (const level of KT_LEVELS) {
      const p = parseLevel(levels[level], level, known);
      if (p) perLevel[level] = p;
    }
  }
  return { level: isKtLevel(r.level) ? r.level : null, perLevel };
}

export function serializeProgress(p: KtProgress): string {
  return JSON.stringify({ level: p.level, perLevel: p.perLevel });
}

type ReadStore = Pick<Storage, "getItem">;
type WriteStore = Pick<Storage, "setItem">;

/** Read the user's progress; a missing, throwing or unreadable store gives the empty progress. */
export function loadProgress(store: ReadStore | null, userId: string, known: Known): KtProgress {
  if (!store) return EMPTY_PROGRESS;
  try {
    return parseProgress(store.getItem(progressKey(userId)), known);
  } catch {
    return EMPTY_PROGRESS;
  }
}

/** Write the user's progress. False when the store is missing or throws: the game goes on in memory. */
export function saveProgress(store: WriteStore | null, userId: string, p: KtProgress): boolean {
  if (!store) return false;
  try {
    store.setItem(progressKey(userId), serializeProgress(p));
    return true;
  } catch {
    return false;
  }
}
