import type { CallTuning, StructuredCaller } from "../../claude/structuredCall";
import { claudeEvent, recordSafely, tokensOf, type RecordUsage } from "../../costs/usageEvent";
import { AnalysisStepError } from "../../voice/analysis/errors";
import type { VocabTranslationMode } from "./mode";
import { buildTranslationMessage, cleanTranslation, hasCyrillic, TranslationAnswerSchema } from "./request";

/**
 * One Vocabulary word's AI translation, and the nightly sweep over every word still waiting
 * (VOC-003, docs/decisions/0335, migration 138). Pure over injected dependencies, so every path
 * is tested with fakes; server.ts wires the real ones.
 *
 * The course's word list and the cache were already read when the word was saved
 * (_vocab_lookup, vocab_add); this runs only for a word that came back without a translation.
 *
 * - Nothing here ever blocks the word: a failure, a refusal or the daily cap leaves it saved and
 *   "translation pending", and the sweep tries again (at most 3 failed calls per phrase).
 * - A call that never answered gives its claim back (the cap counts paid answers); a call the
 *   model ran is recorded in the usage ledger, failures included (0207).
 * - The fill writes only while the word has no translation, so a learner's own survives.
 * - `off` touches nothing.
 */

export type TranslationClaim =
  | { ok: true; claimId: number; phrase: string; phraseKey: string; context: string | null }
  | { ok: false; error: "not_found" | "not_needed" | "in_flight" | "bad_kind" }
  | { ok: false; error: "daily_cap"; retryAt: string };

export type FillResult = { filled: boolean; cached: boolean; released: boolean };

export type TranslationStore = {
  claim(wordId: string): Promise<TranslationClaim>;
  /** translation null + model null: the call never answered; translation null + model: nothing usable. */
  fill(wordId: string, claimId: number, phraseKey: string, translation: string | null, model: string | null): Promise<FillResult>;
  pending(limit: number): Promise<string[]>;
  purgeClaims(): Promise<number>;
};

export type TranslationDeps = {
  mode: VocabTranslationMode;
  store: TranslationStore;
  call: StructuredCaller;
  model: string;
  instruction(): Promise<string>;
  recordUsage: RecordUsage;
};

export type TranslationOutcome =
  | { kind: "off" }
  | { kind: "skipped"; reason: "not_found" | "not_needed" | "in_flight" | "bad_kind" }
  | { kind: "capped"; retryAt: string }
  | { kind: "not_sent"; reason: "cyrillic" }
  | { kind: "done"; translation: string; filled: boolean }
  | { kind: "no_answer" }
  | { kind: "failed"; code: string };

/** 0335: effort low, thinking off, no server-side fallback (Haiku has none), a one-line answer. */
export const TRANSLATION_TUNING: CallTuning = { effort: "low", thinkingOff: true, fallback: false, maxTokens: 256 };

const STEP = "translate";

export async function translateWord(wordId: string, deps: TranslationDeps): Promise<TranslationOutcome> {
  if (deps.mode !== "on") return { kind: "off" };

  const claim = await deps.store.claim(wordId);
  if (!claim.ok) {
    if (claim.error === "daily_cap") return { kind: "capped", retryAt: claim.retryAt };
    return { kind: "skipped", reason: claim.error };
  }

  if (hasCyrillic(claim.phrase)) {
    await deps.store.fill(wordId, claim.claimId, claim.phraseKey, null, null);
    return { kind: "not_sent", reason: "cyrillic" };
  }

  let res;
  try {
    res = await deps.call({
      model: deps.model,
      schema: TranslationAnswerSchema,
      system: await deps.instruction(),
      user: buildTranslationMessage(claim.phrase, claim.context),
      tuning: TRANSLATION_TUNING,
    });
  } catch (e) {
    const code = e instanceof AnalysisStepError ? e.code : "unknown";
    if (e instanceof AnalysisStepError && e.spent) {
      await recordSafely(deps.recordUsage, claudeEvent("vocab_translation", STEP, e.spent, "failed"));
    }
    await deps.store.fill(wordId, claim.claimId, claim.phraseKey, null, null);
    return { kind: "failed", code };
  }
  await recordSafely(deps.recordUsage, claudeEvent("vocab_translation", STEP, { model: res.model, tokens: tokensOf(res.usage) }, "ok"));

  const translation = cleanTranslation(res.parsed);
  const fill = await deps.store.fill(wordId, claim.claimId, claim.phraseKey, translation, res.model);
  if (translation === null) return { kind: "no_answer" };
  return { kind: "done", translation, filled: fill.filled };
}

export type SweepSummary = {
  mode: VocabTranslationMode;
  purgedClaims: number;
  listed: number;
  outcomes: Record<TranslationOutcome["kind"], number>;
  /** The run stopped before the end of its list (time). */
  stoppedEarly: boolean;
};

/** Words per nightly run; a full list waits for the next night (the 0319 shape). */
export const SWEEP_LIMIT = 200;

/**
 * The nightly retry sweep (the 0319 pattern): purge claims older than 48 hours, then translate
 * the oldest waiting words one at a time until the list or `budgetMs` runs out. Re-running it is
 * harmless: a word already filled answers not_needed, and one in flight is skipped.
 */
export async function runTranslationSweep(
  deps: TranslationDeps,
  options: { limit?: number; budgetMs: number; now: () => number },
): Promise<SweepSummary> {
  const outcomes: SweepSummary["outcomes"] = { off: 0, skipped: 0, capped: 0, not_sent: 0, done: 0, no_answer: 0, failed: 0 };
  const purgedClaims = await deps.store.purgeClaims();
  if (deps.mode !== "on") return { mode: deps.mode, purgedClaims, listed: 0, outcomes, stoppedEarly: false };

  const ids = await deps.store.pending(options.limit ?? SWEEP_LIMIT);
  const start = options.now();
  let stoppedEarly = false;
  for (const id of ids) {
    if (options.now() - start > options.budgetMs) {
      stoppedEarly = true;
      break;
    }
    const out = await translateWord(id, deps);
    outcomes[out.kind] += 1;
  }
  return { mode: deps.mode, purgedClaims, listed: ids.length, outcomes, stoppedEarly };
}
