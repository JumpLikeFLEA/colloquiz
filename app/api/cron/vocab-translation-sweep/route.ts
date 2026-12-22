import { NextResponse, type NextRequest } from "next/server";
import { sweepVocabTranslations } from "@/lib/vocabulary/translate/server";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * GET /api/cron/vocab-translation-sweep — the nightly Vocabulary translation sweep (VOC-003,
 * docs/decisions/0335, migration 138), scheduled in vercel.json. Purges cap claims older than
 * 48 hours, then translates the oldest words still waiting (a failed, refused or capped call),
 * at most 200 a run and within 240 s; the rest wait for the next night. It always copies
 * course-list meanings and examples that arrived after a word was saved (VOC-013: database only).
 * With VOCAB_EXTRAS_MODE on too (0346 Decision 4) it then fills the meaning and example of up to
 * 200 words that have a translation and neither, printing how many such words there were before
 * and after. Idempotent: a word already
 * filled is skipped. With VOCAB_TRANSLATION_MODE off it only purges and copies.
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
