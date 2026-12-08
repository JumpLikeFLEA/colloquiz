/**
 * PLAY-025 (docs/decisions/0298) — when the learner last pressed "Retake
 * lesson", per lesson version, in this browser. The player restores and
 * counts only attempts made since, so a reload in the middle of a retake keeps
 * the page clean. Another device has no marker and restores the latest
 * answers. Nothing is deleted: the course page, /my and the best score keep
 * reading every attempt.
 *
 * Server rows are timed by the database's clock and the marker by this
 * browser's, so a clock that runs ahead can hide a retaken answer on reload
 * (it counts as before the marker). Accepted, see 0298.
 */

export const RETAKE_STORAGE_KEY = "alliengll.retake.v1";

type Backend = Pick<Storage, "getItem" | "setItem">;

function browserStorage(): Backend | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function readAll(storage: Backend | null): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(RETAKE_STORAGE_KEY) ?? "{}");
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) if (typeof v === "string") out[k] = v;
    return out;
  } catch {
    return {};
  }
}

/** The last retake of `lessonVersionId` in this browser, or null. */
export function retakeSince(lessonVersionId: string, storage: Backend | null = browserStorage()): string | null {
  if (!lessonVersionId) return null;
  return readAll(storage)[lessonVersionId] ?? null;
}

/** Records a retake of `lessonVersionId` at `at`. A storage that refuses the
 * write (private mode, full) leaves this page's retake in place; a reload
 * then restores the latest answers again. */
export function markRetake(lessonVersionId: string, at: string, storage: Backend | null = browserStorage()): void {
  if (!lessonVersionId || !storage) return;
  try {
    storage.setItem(RETAKE_STORAGE_KEY, JSON.stringify({ ...readAll(storage), [lessonVersionId]: at }));
  } catch {
    // Not fatal: see above.
  }
}
