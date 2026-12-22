import { describe, expect, it } from "vitest";
import { deleteOutcome, translationError, wordFormError, wordRpcOutcome } from "./wordForm";

describe("wordFormError — the typed form's limits", () => {
  it("applies the word rule after vocabPhrase", () => {
    expect(wordFormError("  get rid of. ", "")).toBeNull();
    expect(wordFormError("   ", "")).toBe("empty");
    expect(wordFormError("—", "")).toBe("empty");
    expect(wordFormError("I would rather not do that", "")).toBe("too_many_words");
    expect(wordFormError("unquestionably indistinguishable outcomes", "")).toBe("too_long");
  });

  it("allows 40 characters and 500 in the note, and refuses one more of each", () => {
    const forty = "abcdefghij abcdefghij abcdefghij abcdefg";
    expect(wordFormError(forty, "n".repeat(500))).toBeNull();
    expect(wordFormError(forty + "h", "")).toBe("too_long");
    expect(wordFormError(forty, "n".repeat(501))).toBe("note_too_long");
  });

  it("checks the phrase before the note, as vocab_add does", () => {
    expect(wordFormError("", "n".repeat(501))).toBe("empty");
  });

  it("takes Russian like anything else", () => {
    expect(wordFormError("избавиться от", "")).toBeNull();
  });
});

describe("translationError", () => {
  it("allows 100 characters and refuses 101", () => {
    expect(translationError("т".repeat(100))).toBeNull();
    expect(translationError("т".repeat(101))).toBe("translation_too_long");
  });
});

const row = { id: "w1", phrase: "get rid of", translation: null, note: null, audio_key: null };

describe("wordRpcOutcome", () => {
  it("reads a new word that still needs a translation", () => {
    expect(wordRpcOutcome({ ok: true, existing: false, word: row, needs_translation: true, needs_audio: true }, null)).toEqual({
      ok: true,
      existing: false,
      needsTranslation: true,
      needsAudio: true,
      word: { id: "w1", phrase: "get rid of", translation: null, note: null, audioKey: null },
    });
  });

  it("reads an existing word with its translation and note", () => {
    const got = wordRpcOutcome(
      { ok: true, existing: true, word: { ...row, translation: "избавиться от", note: "n" }, needs_translation: false },
      null,
    );
    expect(got).toMatchObject({ ok: true, existing: true, needsTranslation: false, needsAudio: false, word: { translation: "избавиться от", note: "n" } });
  });

  it("is word_cap on the trigger's PT429 and failed on any other error", () => {
    expect(wordRpcOutcome(null, { code: "PT429" })).toEqual({ ok: false, error: "word_cap" });
    expect(wordRpcOutcome(null, { code: "42501" })).toEqual({ ok: false, error: "failed" });
  });

  it("passes the RPC's known refusals through and makes anything else failed", () => {
    expect(wordRpcOutcome({ ok: false, error: "too_many_words" }, null)).toEqual({ ok: false, error: "too_many_words" });
    expect(wordRpcOutcome({ ok: false, error: "not_readable" }, null)).toEqual({ ok: false, error: "not_readable" });
    expect(wordRpcOutcome({ ok: false, error: "phrase_not_in_context" }, null)).toEqual({ ok: false, error: "failed" });
    expect(wordRpcOutcome({ ok: false, error: 7 }, null)).toEqual({ ok: false, error: "failed" });
  });

  it("never reads a success without a word id as success", () => {
    expect(wordRpcOutcome({ ok: true, word: { phrase: "x" } }, null)).toEqual({ ok: false, error: "failed" });
    expect(wordRpcOutcome({ ok: true }, null)).toEqual({ ok: false, error: "failed" });
    expect(wordRpcOutcome(null, null)).toEqual({ ok: false, error: "failed" });
  });
});

describe("deleteOutcome", () => {
  it("is ok when deleted or already gone", () => {
    expect(deleteOutcome({ ok: true }, null)).toEqual({ ok: true });
    expect(deleteOutcome({ ok: false, error: "not_found" }, null)).toEqual({ ok: true });
  });

  it("passes unauthenticated through and makes an error failed", () => {
    expect(deleteOutcome({ ok: false, error: "unauthenticated" }, null)).toEqual({ ok: false, error: "unauthenticated" });
    expect(deleteOutcome(null, { code: "42501" })).toEqual({ ok: false, error: "failed" });
  });
});
