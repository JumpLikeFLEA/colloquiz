import { describe, expect, it } from "vitest";
import { vocabClipUrl } from "./clipUrl";

describe("vocabClipUrl", () => {
  it("builds the public object URL from the key", () => {
    expect(vocabClipUrl("shared/abc.mp3", "https://p.supabase.co")).toBe("https://p.supabase.co/storage/v1/object/public/vocab-audio/shared/abc.mp3");
  });

  it("tolerates a trailing slash on the host", () => {
    expect(vocabClipUrl("private/x.mp3", "https://p.supabase.co/")).toBe("https://p.supabase.co/storage/v1/object/public/vocab-audio/private/x.mp3");
  });

  it("encodes each segment but keeps the slashes", () => {
    expect(vocabClipUrl("private/a b.mp3", "http://127.0.0.1:54321")).toBe("http://127.0.0.1:54321/storage/v1/object/public/vocab-audio/private/a%20b.mp3");
  });

  it("no key or no host is no URL", () => {
    expect(vocabClipUrl(null, "https://p.supabase.co")).toBeNull();
    expect(vocabClipUrl("", "https://p.supabase.co")).toBeNull();
    expect(vocabClipUrl("shared/abc.mp3", "")).toBeNull();
  });
});
