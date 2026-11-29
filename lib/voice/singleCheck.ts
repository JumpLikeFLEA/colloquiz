import type { AnalysisStatus } from "./analysis/view";

/**
 * A voice exercise with one AI check (docs/decisions/0261). The recorder's rules, pure so
 * they are tested without a browser. The database decides (114: submit_voice_recording's
 * already_checked); this mirror only chooses which controls to draw, and a wrong guess
 * costs a refused Check, never a second analysis.
 */

/**
 * The analysis states after which the exercise may be checked again (0261 Decision 2):
 * the author hid it, it failed, or it was dropped while paused. `limit` and `none` (no
 * analysis row for the take) are open too: no analysis exists, so the database finds
 * nothing that closes the slot.
 */
const REOPENING: ReadonlySet<AnalysisStatus> = new Set<AnalysisStatus>(["failed", "withdrawn", "paused", "limit", "none"]);

/**
 * Whether the learner may Check a take now. With no checked take, yes. With one, only
 * once its analysis is known to be in a reopening state; while the state is unknown
 * (`null`: the first poll has not answered) the check is closed.
 */
export function exerciseCheckOpen(input: { hasChecked: boolean; status: AnalysisStatus | null }): boolean {
  if (!input.hasChecked) return true;
  return input.status !== null && REOPENING.has(input.status);
}
