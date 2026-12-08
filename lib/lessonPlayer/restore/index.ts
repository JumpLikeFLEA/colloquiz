import { scoreItem, type Item, type ItemScoreResult, type ItemTypeName } from "../../items";
import type { LessonDocument } from "../../lessons/parseLessonDocument";
import type { EarlierAttempt } from "../answeredBefore";
import { restoreMatching } from "./matching";
import { restoreOrdering } from "./ordering";
import { restoreSelection } from "./selection";
import { restoreSelectionGrid } from "./selectionGrid";
import { restoreSlots } from "./slots";

/**
 * PLAY-025 (docs/decisions/0298) — a returning learner's answers, put back.
 *
 * Per exercise, the LATEST attempt on the played version is restored (the
 * page looks as the learner left it); the score shown stays the best
 * (docs/handoff.md). The stored response is checked against the current item
 * twice: by the item type's own scorer, which throws on a malformed or
 * impossible response, and by the type's restore function, which turns it
 * into the renderer's state. Either failing leaves that exercise empty, never
 * the lesson. The result shown is re-scored from the response, not read from
 * the stored figure. A latest attempt with no stored response (made before
 * PROG-005, or carried from another version by 0228) restores nothing: an
 * older answer is never shown in its place.
 *
 * Pure, so it is unit-tested without a browser or a database.
 */

/** An attempt as the page reads it: the counted figure (0210) plus, where
 * known, its id, when it was made and the learner's response. */
export type RecordedAttempt = EarlierAttempt & { id?: string; at?: string; response?: unknown };

type StateOf = {
  selection: string[];
  selection_grid: Map<string, boolean>;
  ordering: string[];
  matching: Map<string, string>;
  /** typed: gap id → text; drag: gap id → chip id. */
  slots: Map<string, string>;
};

/** What a renderer starts from: its state and the checked result. */
export type Restored<K extends ItemTypeName> = { state: StateOf[K]; result: ItemScoreResult };

/** One restored exercise. `key` names the attempt, so the renderer remounts
 * when a different attempt is picked (the local store is read after
 * hydration). */
export type RestoredAnswer = { [K in ItemTypeName]: { type: K; key: string } & Restored<K> }[ItemTypeName];

function stateFor(item: Item, response: unknown): StateOf[ItemTypeName] | null {
  switch (item.type) {
    case "selection":
      return restoreSelection(item, response);
    case "selection_grid":
      return restoreSelectionGrid(item, response);
    case "ordering":
      return restoreOrdering(item, response);
    case "matching":
      return restoreMatching(item, response);
    case "slots":
      return restoreSlots(item, response);
  }
}

/** One item's stored response as renderer state plus its re-scored result,
 * or null when it cannot be read. */
export function restoreAnswer(item: Item, response: unknown, key = ""): RestoredAnswer | null {
  if (response === null || response === undefined) return null;
  let result: ItemScoreResult;
  try {
    result = scoreItem(item, response);
  } catch {
    return null;
  }
  const state = stateFor(item, response);
  return state === null ? null : ({ type: item.type, key, state, result } as RestoredAnswer);
}

function time(at: string | undefined): number {
  const t = at === undefined ? NaN : Date.parse(at);
  return Number.isNaN(t) ? -Infinity : t;
}

/**
 * The attempts made at or after `since` (a "Retake lesson" press, an ISO
 * time), or all of them when `since` is null. An attempt with no time (a row
 * carried from another version) is older than any retake.
 */
export function attemptsSince<T extends { at?: string }>(attempts: readonly T[], since: string | null): T[] {
  if (since === null) return [...attempts];
  const from = time(since);
  return attempts.filter((a) => time(a.at) >= from);
}

/** Per exercise of the played version, its latest attempt restored. Blocks
 * whose latest attempt cannot be restored are absent. */
export function latestAnswers(
  document: LessonDocument,
  lessonVersionId: string,
  attempts: readonly RecordedAttempt[],
): Record<string, RestoredAnswer> {
  if (!lessonVersionId) return {};
  const items = new Map<string, Item>();
  for (const b of document) if (b.kind === "practice") items.set(b.id, b.item);

  const latest = new Map<string, RecordedAttempt>();
  for (const a of attempts) {
    if (a.lessonVersionId !== lessonVersionId || !items.has(a.blockId)) continue;
    const current = latest.get(a.blockId);
    // `>=`: of two at the same moment, the later in the list (the local store,
    // which the caller passes after the server's rows).
    if (!current || time(a.at) >= time(current.at)) latest.set(a.blockId, a);
  }

  const out: Record<string, RestoredAnswer> = {};
  for (const [blockId, a] of latest) {
    const restored = restoreAnswer(items.get(blockId)!, a.response, `${a.id ?? ""}@${a.at ?? ""}`);
    if (restored) out[blockId] = restored;
  }
  return out;
}
