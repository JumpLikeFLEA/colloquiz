import { NextResponse } from "next/server";
import { getCourseAccess } from "@/lib/courseAccess";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * VOC-004 (issue 425, plan v2, owner 2026-12-22) — TEMPORARY. The reachability check of acceptance
 * line 1: GET, admin only, voices three fixed phrases (one word, three words, five words and
 * 39 characters) with the chosen voice on Google's EU endpoint and prints, per phrase, the HTTP
 * status, the latency, the MP3 bytes and Google's error status on failure. The byte counts are the
 * per-clip figures for the storage projection (acceptance line 5).
 *
 * The key goes in the `X-Goog-Api-Key` header, never the URL, and is never printed; neither is a
 * response body. Removed in the card's final commit, before the card closes.
 */
const ENDPOINT = "https://eu-texttospeech.googleapis.com/v1/text:synthesize";
const VOICE = "en-US-Chirp3-HD-Leda";
const PHRASES = ["hello", "see you later", "take responsibility for everything else"];

type ProbeResult = { characters: number; status: number | null; ms: number; bytes: number | null; error: string | null };

async function probeOne(key: string, text: string): Promise<ProbeResult> {
  const started = Date.now();
  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key },
      body: JSON.stringify({
        input: { text },
        voice: { languageCode: "en-US", name: VOICE },
        audioConfig: { audioEncoding: "MP3" },
      }),
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
    const ms = Date.now() - started;
    const json = (await res.json().catch(() => null)) as { audioContent?: unknown; error?: { status?: unknown } } | null;
    if (!res.ok) {
      const status = typeof json?.error?.status === "string" ? json.error.status : "unreadable error body";
      return { characters: text.length, status: res.status, ms, bytes: null, error: status };
    }
    const audio = typeof json?.audioContent === "string" ? json.audioContent : null;
    if (!audio) return { characters: text.length, status: res.status, ms, bytes: null, error: "no audioContent" };
    return { characters: text.length, status: res.status, ms, bytes: Buffer.from(audio, "base64").length, error: null };
  } catch (e) {
    const name = e instanceof Error ? e.name : "error";
    return { characters: text.length, status: null, ms: Date.now() - started, bytes: null, error: name };
  }
}

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  const access = await getCourseAccess();
  if (!access.isAdmin) return NextResponse.json({ error: "Admin only." }, { status: 403, headers });

  const key = process.env.GOOGLE_TTS_API_KEY;
  if (!key) return NextResponse.json({ endpoint: ENDPOINT, voice: VOICE, keySet: false }, { status: 500, headers });

  const results: ProbeResult[] = [];
  for (const text of PHRASES) results.push(await probeOne(key, text));
  const reached = results.every((r) => r.status === 200 && r.bytes !== null);
  return NextResponse.json({ endpoint: ENDPOINT, voice: VOICE, keySet: true, reached, results }, { headers });
}
