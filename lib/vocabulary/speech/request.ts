import { hasCyrillic } from "../translate/request";

/**
 * Google Cloud Text-to-Speech's REST call, as VOC-004 makes it (docs/decisions/0350): the EU
 * endpoint, the chosen voice, MP3, and the phrase as plain text, never SSML. The key travels in
 * the `X-Goog-Api-Key` header (server.ts), never in this URL, so it is in no log line.
 */
export const SPEECH_ENDPOINT = "https://eu-texttospeech.googleapis.com/v1/text:synthesize";

export function buildSpeechRequest(text: string, voice: string) {
  return {
    input: { text },
    voice: { languageCode: voice.slice(0, 5), name: voice },
    audioConfig: { audioEncoding: "MP3" },
  };
}

/**
 * What Google bills: "the total number of characters in the input string ..., including spaces"
 * (pricing page, 2026-12-22). Counted in code points, so a character outside the BMP is one.
 */
export function billedCharacters(text: string): number {
  return [...text].length;
}

/** An English voice is never given Russian (0350, "Built"); 144's sweep holds the same test. */
export function speakable(phrase: string): boolean {
  return phrase.trim().length > 0 && !hasCyrillic(phrase);
}

export type SpeechAnswer = { ok: true; audio: Uint8Array } | { ok: false; status: number | null; error: string };

/**
 * Reads Google's answer. A 200 carries `audioContent` (base64 MP3); anything else carries
 * `error.status` (e.g. INVALID_ARGUMENT), which is all that is ever logged: never the body,
 * which may echo the phrase.
 */
export function readSpeechAnswer(status: number, body: unknown): SpeechAnswer {
  const json = (body ?? {}) as { audioContent?: unknown; error?: { status?: unknown } };
  if (status !== 200) {
    const code = typeof json.error?.status === "string" ? json.error.status : "unreadable_error";
    return { ok: false, status, error: code };
  }
  if (typeof json.audioContent !== "string" || json.audioContent.length === 0) {
    return { ok: false, status, error: "no_audio" };
  }
  const audio = Uint8Array.from(Buffer.from(json.audioContent, "base64"));
  if (audio.length === 0) return { ok: false, status, error: "no_audio" };
  return { ok: true, audio };
}
