import { NextResponse, type NextRequest } from "next/server";
import { sweepVocabTranslations } from "@/lib/vocabulary/translate/server";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * GET /api/cron/vocab-translation-sweep — the nightly Vocabulary translation sweep (VOC-003,
 * docs/decisions/0335, migration 138), scheduled in vercel.json. Purges cap claims older than
 * 48 hours, then translates the oldest words still waiting (a failed, refused or capped call),
 * at most 200 a run and within 240 s; the rest wait for the next night. Idempotent: a word
 * already filled is skipped. With VOCAB_TRANSLATION_MODE off it only purges.
 *
 * The voice-analysis-sweep guard: without CRON_SECRET, and its Bearer header, it refuses
 * everything. Logs carry counts only, never a phrase.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const noStore = { "Cache-Control": "no-store" };
  try {
    const summary = await sweepVocabTranslations(240_000);
    console.info("vocab translation sweep:", JSON.stringify(summary));
    if (summary.stoppedEarly) console.error("vocab translation sweep: out of time; the rest wait for tomorrow");
    return NextResponse.json(summary, { headers: noStore });
  } catch (e) {
    console.error("vocab translation sweep failed:", e instanceof Error ? e.message : "error");
    return NextResponse.json({ error: "vocab translation sweep failed" }, { status: 500, headers: noStore });
  }
}
