/**
 * PLAY-025 (docs/decisions/0298) — a stored `ordering` response back into
 * OrderingRenderer's state: the learner's sequence. Null unless it is a full
 * permutation of the item's element ids (lib/items/ordering.ts's own rule).
 */
import type { OrderingItem } from "../../items";

export function restoreOrdering(item: OrderingItem, response: unknown): string[] | null {
  if (typeof response !== "object" || response === null) return null;
  const order = (response as { order?: unknown }).order;
  if (!Array.isArray(order) || !order.every((id) => typeof id === "string")) return null;
  const ids = item.payload.elements.map((e) => e.id);
  if (order.length !== ids.length || new Set(order).size !== order.length) return null;
  const known = new Set(ids);
  return order.every((id) => known.has(id)) ? [...order] : null;
}
