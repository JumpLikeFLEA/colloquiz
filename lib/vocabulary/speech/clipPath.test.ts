import { describe, expect, it } from "vitest";
import { isPrivateClipPath, newPrivateClipPath, sharedClipPath, usesSharedClip } from "./clipPath";
import { VOCAB_VOICE } from "./mode";

describe("sharedClipPath", () => {
  // The path cases: supabase/verify/144_vocab_speech.sql section 3 asserts the same values for
  // _vocab_shared_audio_path, which vocab_fill_audio checks.
  it("matches 144's SQL for an ASCII and a non-ASCII phrase", () => {
    expect(sharedClipPath("break the ice", VOCAB_VOICE)).toBe("shared/4fc19d1e3fe2b3006f53564d772bb734b4832a2f6dba4c7c220eee9e67b7e922.mp3");
    expect(sharedClipPath("café au lait", VOCAB_VOICE)).toBe("shared/aa41629c69b8802f205b74773492c8a3a069b006ecc8e5d8ea5163066bfaad65.mp3");
  });

  it("changes with the voice", () => {
    expect(sharedClipPath("break the ice", "en-US-Neural2-F")).not.toBe(sharedClipPath("break the ice", VOCAB_VOICE));
  });
});

describe("private paths", () => {
  it("a new private path is a random uuid under private/, and passes the check", () => {
    const a = newPrivateClipPath();
    expect(a).toMatch(/^private\/[0-9a-f-]{36}\.mp3$/);
    expect(isPrivateClipPath(a)).toBe(true);
    expect(newPrivateClipPath()).not.toBe(a);
  });

  it("a shared, malformed or missing path is not private, so it is never removed", () => {
    expect(isPrivateClipPath(sharedClipPath("run", VOCAB_VOICE))).toBe(false);
    expect(isPrivateClipPath("private/x.mp3")).toBe(false);
    expect(isPrivateClipPath("private/../shared/a.mp3")).toBe(false);
    expect(isPrivateClipPath(null)).toBe(false);
    expect(isPrivateClipPath(undefined)).toBe(false);
  });

  it("only lesson_text uses the shared store (0332 4.4)", () => {
    expect(usesSharedClip("lesson_text")).toBe(true);
    for (const origin of ["typed", "fix", "import"]) expect(usesSharedClip(origin)).toBe(false);
  });
});
