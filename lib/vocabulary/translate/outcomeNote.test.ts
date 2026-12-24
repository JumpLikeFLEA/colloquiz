import { describe, expect, it } from "vitest";
import { outcomeNote } from "./outcomeNote";

describe("outcomeNote", () => {
  it("names the switch when it is off, and the code when a call failed", () => {
    expect(outcomeNote({ kind: "off" })).toContain("VOCAB_TRANSLATION_MODE");
    expect(outcomeNote({ kind: "failed", code: "llm_http_401" })).toBe("call failed (llm_http_401)");
    expect(outcomeNote({ kind: "capped", retryAt: "2026-12-25T10:00:00Z" })).toBe("daily cap reached");
    expect(outcomeNote({ kind: "no_answer" })).toBe("no usable answer");
  });

  it("is silent when the word was filled, or was never going to be sent", () => {
    expect(outcomeNote({ kind: "done", translation: "ученик", filled: true })).toBeNull();
    expect(outcomeNote({ kind: "skipped", reason: "not_needed" })).toBeNull();
    expect(outcomeNote({ kind: "not_sent", reason: "cyrillic" })).toBeNull();
  });
});
