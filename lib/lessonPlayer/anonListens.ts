/**
 * PROG-026 (docs/decisions/0310) — the anonymous counterpart of
 * `lesson_listens` (migration 126): which audio clips this browser has
 * listened to, as (lesson version, block) pairs, oldest first. PLAY-027's
 * player writes it (`recordAnonListen`) when a clip counts as listened;
 * `lessonListen.ts` uploads it once a session exists, and `claimPayload.ts`
 * carries it through the cross-browser claim (0048).
 *
 * Unlike `anonOpens.ts`, it IS uploaded on sign-in: a listen is a required
 * block of a lesson (0310 Decision 4), so losing it would un-complete a
 * lesson the learner finished before signing up.
 *
 * Same storage posture as attemptStore.ts: every access is guarded, and a
 * blocked or full store degrades to "nothing listened".
 */

export const LISTENS_STORAGE_KEY = "alliengll.listens.v1";
const SCHEMA_VERSION = 1;
const MAX_LISTENS = 500;

export type AnonListen = { lessonVersionId: string; blockId: string };

export interface ListensStorageBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function sameListen(a: AnonListen, b: AnonListen): boolean {
  return a.lessonVersionId === b.lessonVersionId && a.blockId === b.blockId;
}

/** Listens, oldest first, duplicates dropped. Never throws: anything
 * unreadable is "none", and a malformed entry is skipped. */
export function parseListens(raw: string | null): AnonListen[] {
  if (raw === null) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return [];
    const p = parsed as { version?: unknown; listens?: unknown };
    if (p.version !== SCHEMA_VERSION || !Array.isArray(p.listens)) return [];
    const out: AnonListen[] = [];
    for (const entry of p.listens) {
      if (typeof entry !== "object" || entry === null) continue;
      const { lessonVersionId, blockId } = entry as { lessonVersionId?: unknown; blockId?: unknown };
      if (typeof lessonVersionId !== "string" || !lessonVersionId) continue;
      if (typeof blockId !== "string" || !blockId) continue;
      const listen = { lessonVersionId, blockId };
      if (!out.some((l) => sameListen(l, listen))) out.push(listen);
    }
    return out;
  } catch {
    return [];
  }
}

/** `listen` added once (a repeat keeps its first place: the first listen is
 * what counts), capped to the most recent `MAX_LISTENS`. */
export function withListen(listens: readonly AnonListen[], listen: AnonListen): AnonListen[] {
  if (listens.some((l) => sameListen(l, listen))) return [...listens];
  return [...listens, listen].slice(-MAX_LISTENS);
}

/** `listens` without any of `done`. */
export function withoutListens(listens: readonly AnonListen[], done: readonly AnonListen[]): AnonListen[] {
  return listens.filter((l) => !done.some((d) => sameListen(l, d)));
}

function defaultBackend(): ListensStorageBackend | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function write(backend: ListensStorageBackend, listens: readonly AnonListen[]): void {
  backend.setItem(LISTENS_STORAGE_KEY, JSON.stringify({ version: SCHEMA_VERSION, listens }));
}

/** Every listen stored in this browser. Never throws. */
export function readAnonListens(backend: ListensStorageBackend | null = defaultBackend()): AnonListen[] {
  if (!backend) return [];
  try {
    return parseListens(backend.getItem(LISTENS_STORAGE_KEY));
  } catch {
    return [];
  }
}

/** Records that this browser listened to a clip. Best-effort. */
export function recordAnonListen(
  lessonVersionId: string,
  blockId: string,
  backend: ListensStorageBackend | null = defaultBackend(),
): void {
  if (!lessonVersionId || !blockId || !backend) return;
  try {
    write(backend, withListen(parseListens(backend.getItem(LISTENS_STORAGE_KEY)), { lessonVersionId, blockId }));
  } catch {
    // Storage unavailable or full: listening must never fail on this.
  }
}

/** Removes `done` (uploaded) from the store, re-reading it first so a listen
 * recorded while the upload ran is kept. Best-effort. */
export function removeAnonListens(
  done: readonly AnonListen[],
  backend: ListensStorageBackend | null = defaultBackend(),
): void {
  if (!backend || done.length === 0) return;
  try {
    write(backend, withoutListens(parseListens(backend.getItem(LISTENS_STORAGE_KEY)), done));
  } catch {
    // The next upload retries them; record_lesson_listen is idempotent.
  }
}

/** A listen as one element of the pending_claims payload (migration 126,
 * section 5): `record_lesson_attempts` skips it (no attempt_id), and
 * `claim_pending_claim` records it through `record_lesson_listen`. */
export type ListenClaimElement = { kind: "listen"; lesson_version_id: string; block_id: string };

export function toListenClaimPayload(listens: readonly AnonListen[]): ListenClaimElement[] {
  return listens.map((l) => ({ kind: "listen", lesson_version_id: l.lessonVersionId, block_id: l.blockId }));
}
