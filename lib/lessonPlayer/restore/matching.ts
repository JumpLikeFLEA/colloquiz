/**
 * PLAY-025 (docs/decisions/0298) — a stored `matching` response back into the
 * state both matching renderers hold (pairs and sort, MatchingRenderer and
 * BucketRenderer): left id → right id. Null when the stored value is not that
 * shape, repeats a left id or names an unknown element. A right id used twice
 * is kept: the scorer allows it (docs/decisions/0013).
 */
import type { MatchingItem } from "../../items";

export function restoreMatching(item: MatchingItem, response: unknown): Map<string, string> | null {
  if (!Array.isArray(response)) return null;
  const left = new Set(item.payload.left.map((e) => e.id));
  const right = new Set(item.payload.right.map((e) => e.id));
  const out = new Map<string, string>();
  for (const entry of response) {
    if (typeof entry !== "object" || entry === null) return null;
    const { left: l, right: r } = entry as { left?: unknown; right?: unknown };
    if (typeof l !== "string" || typeof r !== "string" || !left.has(l) || !right.has(r) || out.has(l)) return null;
    out.set(l, r);
  }
  return out;
}
