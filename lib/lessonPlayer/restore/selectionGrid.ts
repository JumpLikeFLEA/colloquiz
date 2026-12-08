/**
 * PLAY-025 (docs/decisions/0298) — a stored `selection_grid` response back
 * into SelectionGridRenderer's state: row id → True/False. Null when the
 * stored value is not that shape, repeats a row or names an unknown one.
 */
import type { SelectionGridItem } from "../../items";

export function restoreSelectionGrid(item: SelectionGridItem, response: unknown): Map<string, boolean> | null {
  if (!Array.isArray(response)) return null;
  const known = new Set(item.payload.rows.map((r) => r.id));
  const out = new Map<string, boolean>();
  for (const entry of response) {
    if (typeof entry !== "object" || entry === null) return null;
    const { rowId, answer } = entry as { rowId?: unknown; answer?: unknown };
    if (typeof rowId !== "string" || typeof answer !== "boolean" || !known.has(rowId) || out.has(rowId)) return null;
    out.set(rowId, answer);
  }
  return out;
}
