/**
 * PLAY-025 (docs/decisions/0298) — a stored `slots` response back into
 * SlotsRenderer's state, both inputs:
 *
 * - typed: gap id → the text the learner typed, as typed;
 * - drag: gap id → the CHIP id placed there. A drag response stores the
 *   chip's text, not its id (`buildSlotsResponseFromChips`), so each answer is
 *   matched back to a chip with that text that is not already placed: every
 *   gap holding its own chip's text first, then the rest in order. Chips are the gaps' first accepted answers
 *   (DragSlots), so on the same lesson version every stored text has a chip.
 *
 * Null when the stored value is not that shape, repeats or names an unknown
 * gap, or (drag) carries a text no free chip has.
 */
import type { SlotsItem } from "../../items";

export function restoreSlots(item: SlotsItem, response: unknown): Map<string, string> | null {
  if (!Array.isArray(response)) return null;
  const gaps = item.payload.gaps;
  const known = new Set(gaps.map((g) => g.id));
  const answers = new Map<string, string>();
  for (const entry of response) {
    if (typeof entry !== "object" || entry === null) return null;
    const { gapId, answer } = entry as { gapId?: unknown; answer?: unknown };
    if (typeof gapId !== "string" || typeof answer !== "string" || !known.has(gapId) || answers.has(gapId)) return null;
    answers.set(gapId, answer);
  }
  if (item.payload.input === "typed") return answers;

  const chipText = new Map(gaps.map((g) => [g.id, g.acceptedAnswers[0]]));
  const placed = new Map<string, string>();
  // Own chips first, so another gap's answer never takes a chip its own gap needs.
  for (const [gapId, answer] of answers) if (chipText.get(gapId) === answer) placed.set(gapId, gapId);
  const used = new Set(placed.values());
  for (const [gapId, answer] of answers) {
    if (placed.has(gapId)) continue;
    const chipId = gaps.find((g) => !used.has(g.id) && chipText.get(g.id) === answer)?.id;
    if (chipId === undefined) return null;
    used.add(chipId);
    placed.set(gapId, chipId);
  }
  return placed;
}
