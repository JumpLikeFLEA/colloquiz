// The recorder's browser-detection rules (VOICE-005, docs/decisions/0111), moved out of
// ./recorder.ts by docs/decisions/0366 so they import nothing: ./recorder.ts imports ./recording,
// which reaches the lesson schemas and the schema library. /my/keep-talking measured 203.3 KB
// importing ./recorder and 177.4 KB importing this (`npm run budget:local`, 0366 "Measured"). No browser globals are read here: the caller passes in what it
// detected, so every rule is testable under vitest without a MediaRecorder.

/** Requested explicitly: Chrome's unrequested default is ~940 KB per minute,
 * 32 kbps is ~240 KB per minute, and the request was honoured on both
 * desktop browsers measured (docs/decisions/0097, "Bitrate"). */
export const VOICE_RECORDER_BITS_PER_SECOND = 32_000;

/** Tried in order with MediaRecorder.isTypeSupported. Opus in webm is what
 * Chrome produced in 0097; ogg is Firefox's other claim; mp4 is what Safari
 * is assumed to record (unmeasured, 0110 Decision 1). */
export const VOICE_RECORDER_CANDIDATES = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"] as const;

/** The first candidate the browser claims, or null to let the browser pick
 * its own default (the container is then read from the bytes). */
export function pickRecorderMimeType(isTypeSupported: ((type: string) => boolean) | undefined): string | null {
  if (!isTypeSupported) return null;
  for (const type of VOICE_RECORDER_CANDIDATES) {
    try {
      if (isTypeSupported(type)) return type;
    } catch {
      // A browser that throws on an unknown type just doesn't support it.
    }
  }
  return null;
}

export type RecorderSupport = "supported" | "unsupported";

/** Feature detection, never a user-agent sniff (0097, "In-app-browser
 * fallback"): getUserMedia AND MediaRecorder must both exist. */
export function recorderSupport(env: { hasGetUserMedia: boolean; hasMediaRecorder: boolean }): RecorderSupport {
  return env.hasGetUserMedia && env.hasMediaRecorder ? "supported" : "unsupported";
}

