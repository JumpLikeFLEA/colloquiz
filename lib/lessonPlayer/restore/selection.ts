/**
 * PLAY-025 (docs/decisions/0298) — a stored `selection` response back into
 * SelectionRenderer's state: the selected option ids. Null when the stored
 * value is not that shape or names an option the item no longer has.
 */
import type { SelectionItem } from "../../items";

export function restoreSelection(item: SelectionItem, response: unknown): string[] | null {
  if (typeof response !== "object" || response === null) return null;
  const ids = (response as { selectedOptionIds?: unknown }).selectedOptionIds;
  if (!Array.isArray(ids) || !ids.every((id) => typeof id === "string")) return null;
  const known = new Set(item.payload.options.map((o) => o.id));
  if (!ids.every((id) => known.has(id)) || new Set(ids).size !== ids.length) return null;
  return [...ids];
}
