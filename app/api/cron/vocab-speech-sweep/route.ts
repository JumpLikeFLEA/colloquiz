import { NextResponse, type NextRequest } from "next/server";
import { sweepVocabSpeech } from "@/lib/vocabulary/speech/server";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * GET /api/cron/vocab-speech-sweep — the nightly Vocabulary pronunciation sweep (VOC-004,
 * docs/decisions/0350, migration 144), scheduled in vercel.json after the translation sweep.
 * With VOCAB_SPEECH_MODE on it voices the oldest words still without a clip (a failed, refused or
 * capped generation), at most 200 a run and within 240 s, stopping a phrase after 3 failed tries;
 * then, whatever the switch, it removes private clips no word references (a deleted word or
 * account whose removal failed). Idempotent.
 *
 * The voice-analysis-sweep guard: without CRON_SECRET, and its Bearer header, it refuses
 * everything. The log carries counts and Google's error statuses only, never a phrase (owner,
 * 2026-12-22).
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const noStore = { "Cache-Control": "no-store" };
  try {
    const summary = await sweepVocabSpeech(240_000);
    console.info("vocab speech sweep:", JSON.stringify(summary));
    if (summary.stoppedEarly) console.error("vocab speech sweep: out of time; the rest wait for tomorrow");
    return NextResponse.json(summary, { headers: noStore });
  } catch (e) {
    console.error("vocab speech sweep failed:", e instanceof Error ? e.message : "error");
    return NextResponse.json({ error: "vocab speech sweep failed" }, { status: 500, headers: noStore });
  }
}
