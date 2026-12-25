// The recorder's pure rules (VOICE-005, docs/decisions/0111). No browser
// globals are read here: the component passes in what it detected, so every
// rule is testable under vitest without a MediaRecorder.

import { isVoiceMimeType, type VoiceMimeType } from "./recording";

// The browser-detection rules live in ./recorderMime, which imports nothing, so a player that
// only records on the device (Keep Talking, docs/decisions/0366) does not pull ./recording's
// schema library into its chunk. Re-exported here for the lesson recorder and its tests.
export {
  pickRecorderMimeType,
  recorderSupport,
  VOICE_RECORDER_BITS_PER_SECOND,
  VOICE_RECORDER_CANDIDATES,
  type RecorderSupport,
} from "./recorderMime";

/** "audio/webm;codecs=opus" -> "audio/webm"; anything outside the bucket's
 * list -> null. */
export function bareVoiceMime(type: string | null | undefined): VoiceMimeType | null {
  if (!type) return null;
  const bare = type.split(";")[0].trim().toLowerCase();
  return isVoiceMimeType(bare) ? bare : null;
}

/** The container, read from the first bytes of the take. Firefox reports an
 * empty MIME on both the recorder and the blob (0097), so the bytes are the
 * only thing that can't be wrong.
 *   webm: EBML magic 1A 45 DF A3
 *   ogg:  "OggS"
 *   mp4:  "ftyp" at offset 4 */
export function sniffVoiceMime(head: Uint8Array): VoiceMimeType | null {
  if (head.length >= 4 && head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) return "audio/webm";
  if (head.length >= 4 && head[0] === 0x4f && head[1] === 0x67 && head[2] === 0x67 && head[3] === 0x53) return "audio/ogg";
  if (head.length >= 8 && head[4] === 0x66 && head[5] === 0x74 && head[6] === 0x79 && head[7] === 0x70) return "audio/mp4";
  return null;
}

/** The content type a take is uploaded with: the bytes first, then what the
 * blob or the recorder said, then what was requested. Null means the take is
 * in no container the bucket accepts; it can be listened to, not sent. */
export function resolveUploadMime(
  head: Uint8Array,
  reported: string | null | undefined,
  requested: string | null | undefined,
): VoiceMimeType | null {
  return sniffVoiceMime(head) ?? bareVoiceMime(reported) ?? bareVoiceMime(requested);
}

/** 0:07, 2:30, 10:00 — the recording clock. */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Upload progress as a whole percent, 0-100. */
export function uploadPercent(loaded: number, total: number): number {
  if (!(total > 0)) return 0;
  return Math.min(100, Math.max(0, Math.round((loaded / total) * 100)));
}

/** What the submit route's refusal means for the recorder.
 *   practice: this learner can't send here (no enrolment the lesson is open
 *             through, 0110 Decision 2) — fall back to local-only practice;
 *   locked:   feedback was published meanwhile — reload to show it;
 *   sent:     the same take was already accepted (a retried send whose first
 *             answer was lost) — treat as sent;
 *   capped:   the AI feedback limit for this task or day (096, VOICE-014): nothing was
 *             sent, and retrying at once would be refused again;
 *   checked:  a voice exercise already has its one AI check (114, docs/decisions/0261):
 *             nothing was sent;
 *   retry:    anything else, the learner may try again. */
export type SubmitOutcome = "sent" | "practice" | "locked" | "capped" | "checked" | "retry";

export function submitOutcome(status: number, error: string | null | undefined): SubmitOutcome {
  if (status >= 200 && status < 300) return "sent";
  switch (error) {
    case "duplicate_submission":
      return "sent";
    case "not_enrolled":
    case "lesson_not_open":
    case "not_a_voice_block":
    case "unauthenticated":
      return "practice";
    case "locked":
      return "locked";
    case "voice_cap":
      return "capped";
    case "already_checked":
      return "checked";
    default:
      return "retry";
  }
}
