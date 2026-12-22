import { describe, expect, it } from "vitest";
import { parseVocabSpeechMode, VOCAB_VOICE } from "./mode";
import { billedCharacters, buildSpeechRequest, readSpeechAnswer, speakable, SPEECH_ENDPOINT } from "./request";

describe("parseVocabSpeechMode", () => {
  it("only `on` is on", () => {
    expect(parseVocabSpeechMode("on")).toBe("on");
    expect(parseVocabSpeechMode(" ON ")).toBe("on");
    for (const raw of [undefined, null, "", "off", "true", "1", "onn"]) expect(parseVocabSpeechMode(raw)).toBe("off");
  });
});

describe("the request", () => {
  it("goes to the EU endpoint, with no key in the URL", () => {
    expect(SPEECH_ENDPOINT).toBe("https://eu-texttospeech.googleapis.com/v1/text:synthesize");
    expect(SPEECH_ENDPOINT).not.toMatch(/key=/);
  });

  it("sends the phrase as plain text, the chosen voice and MP3", () => {
    expect(buildSpeechRequest("break the ice", VOCAB_VOICE)).toEqual({
      input: { text: "break the ice" },
      voice: { languageCode: "en-US", name: "en-US-Chirp3-HD-Leda" },
      audioConfig: { audioEncoding: "MP3" },
    });
  });

  it("bills characters with spaces, one per code point", () => {
    expect(billedCharacters("take responsibility for everything else")).toBe(39);
    expect(billedCharacters("café")).toBe(4);
    expect(billedCharacters("a 😀")).toBe(3);
  });

  it("never voices Russian or an empty phrase", () => {
    expect(speakable("break the ice")).toBe(true);
    expect(speakable("привет")).toBe(false);
    expect(speakable("hello мир")).toBe(false);
    expect(speakable("   ")).toBe(false);
  });
});

describe("readSpeechAnswer", () => {
  it("decodes the MP3 of a 200", () => {
    const audio = Buffer.from([0xff, 0xf3, 0x44, 0xc4]);
    const out = readSpeechAnswer(200, { audioContent: audio.toString("base64") });
    expect(out).toEqual({ ok: true, audio: Uint8Array.from(audio) });
  });

  it("reports Google's error status only, never the body's message", () => {
    const out = readSpeechAnswer(400, { error: { code: 400, status: "INVALID_ARGUMENT", message: "the phrase was: secret" } });
    expect(out).toEqual({ ok: false, status: 400, error: "INVALID_ARGUMENT" });
    expect(JSON.stringify(out)).not.toContain("secret");
  });

  it("an unreadable error body and a 200 without audio are failures", () => {
    expect(readSpeechAnswer(503, null)).toEqual({ ok: false, status: 503, error: "unreadable_error" });
    expect(readSpeechAnswer(200, {})).toEqual({ ok: false, status: 200, error: "no_audio" });
    expect(readSpeechAnswer(200, { audioContent: "" })).toEqual({ ok: false, status: 200, error: "no_audio" });
  });
});
