import { voiceCopy } from "../alliengll/voiceCopy";
import type { VoiceCap } from "./analysisCaps";

type CapCopy = Pick<typeof voiceCopy, "capNotSent" | "capTask" | "capDaily" | "capDailyRetry" | "capDailyLater">;

/**
 * The line the recorder shows when a send is refused for a cap (VOICE-014,
 * docs/decisions/0189; the cap itself is 0185). Pure: the caller passes how a time is
 * written, so a test does not depend on the machine's zone, and the strings, so the
 * lesson's language reaches it (docs/decisions/0364; English by default).
 */
export function capNoticeText(cap: VoiceCap, formatTime: (iso: string) => string, copy: CapCopy = voiceCopy): string {
  if (cap.kind === "task_cap") return `${copy.capNotSent} ${copy.capTask}`;
  const when = cap.retryAt ? `${copy.capDailyRetry} ${formatTime(cap.retryAt)}.` : copy.capDailyLater;
  return `${copy.capNotSent} ${copy.capDaily} ${when}`;
}
