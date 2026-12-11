/**
 * PLAY-027 (docs/decisions/0312) — the one piece of the listens store in a
 * lesson's first load: which clips of one version this browser has listened
 * to, so a reload draws them listened. Deliberately not `anonListens.ts`,
 * which stays out of the entry chunk; everything that writes the store loads
 * on the first play (`listenOnPlay.ts`).
 *
 * The key is repeated here, not imported, for the same reason;
 * `listenedAtLoad.test.ts` checks it is `anonListens`' key and that this
 * reader agrees with `parseListens`.
 */

export const LISTENS_KEY = "alliengll.listens.v1";

/** Block ids listened to on `lessonVersionId`, from `read()` (this browser's
 * localStorage by default). Never throws: anything unreadable is "none". */
export function readListenedBlockIds(
  lessonVersionId: string,
  read: () => string | null = () => window.localStorage.getItem(LISTENS_KEY),
): string[] {
  try {
    const p = JSON.parse(read() ?? "null") as { version?: unknown; listens?: unknown } | null;
    if (p?.version !== 1 || !Array.isArray(p.listens)) return [];
    return (p.listens as { lessonVersionId?: unknown; blockId?: unknown }[]).flatMap((l) =>
      l?.lessonVersionId === lessonVersionId && typeof l.blockId === "string" && l.blockId ? [l.blockId] : [],
    );
  } catch {
    return [];
  }
}
