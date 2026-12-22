/**
 * VIS-010 (docs/decisions/0347) — Match no longer keeps a best time. VOC-010's store (0344) wrote
 * this key to localStorage; the Match page removes it once on load and writes nothing in its place.
 * Guarded like every storage access on the English surface (ANON-002): a blocked or throwing store
 * is left alone and playing never fails on it.
 */
export const LEGACY_MATCH_BEST_KEY = "alliengll.quiz.matchBest.v1";

export interface RemovableStore {
  getItem(key: string): string | null;
  removeItem(key: string): void;
}

function defaultStore(): RemovableStore | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

/** Removes the old best-time key when it is there. Says whether it removed one. Never throws. */
export function clearLegacyMatchBest(store: RemovableStore | null = defaultStore()): boolean {
  if (!store) return false;
  try {
    if (store.getItem(LEGACY_MATCH_BEST_KEY) === null) return false;
    store.removeItem(LEGACY_MATCH_BEST_KEY);
    return true;
  } catch {
    return false;
  }
}
