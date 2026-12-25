import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as viaRecorder from "./recorder";
import { pickRecorderMimeType, recorderSupport, VOICE_RECORDER_BITS_PER_SECOND, VOICE_RECORDER_CANDIDATES } from "./recorderMime";

describe("recorderMime", () => {
  it("imports nothing, so a client chunk that uses it carries no schema library (docs/decisions/0366)", () => {
    const src = readFileSync(join(import.meta.dirname, "recorderMime.ts"), "utf8");
    expect(src).not.toMatch(/^\s*import\s/m);
    expect(src).not.toMatch(/\brequire\(/);
  });

  it("is what ./recorder re-exports, so the lesson recorder and Keep Talking share one rule", () => {
    expect(viaRecorder.pickRecorderMimeType).toBe(pickRecorderMimeType);
    expect(viaRecorder.recorderSupport).toBe(recorderSupport);
    expect(viaRecorder.VOICE_RECORDER_CANDIDATES).toBe(VOICE_RECORDER_CANDIDATES);
    expect(viaRecorder.VOICE_RECORDER_BITS_PER_SECOND).toBe(VOICE_RECORDER_BITS_PER_SECOND);
  });

  it("needs getUserMedia and MediaRecorder both", () => {
    expect(recorderSupport({ hasGetUserMedia: true, hasMediaRecorder: true })).toBe("supported");
    expect(recorderSupport({ hasGetUserMedia: true, hasMediaRecorder: false })).toBe("unsupported");
    expect(recorderSupport({ hasGetUserMedia: false, hasMediaRecorder: true })).toBe("unsupported");
  });
});
