import type { CallTuning, StructuredCaller } from "../../claude/structuredCall";
import { claudeEvent, recordSafely, tokensOf, type RecordUsage } from "../../costs/usageEvent";
import { AnalysisStepError } from "../../voice/analysis/errors";
import { cleanExample, cleanMeaning } from "../extras";
import type { VocabExtrasMode, VocabTranslationMode } from "./mode";
import { buildTranslationMessage, cleanTranslation, hasCyrillic, TranslationAnswerSchema } from "./request";

/**
 * One Vocabulary word's AI translation, and the nightly sweep over every word still waiting
 * (VOC-003, docs/decisions/0335, migration 138). Since VOC-013 (0346, migration 143) the same
 * call also returns a short English meaning and a second example, and the sweep has a second
 * pass that fills those two for words that already have a translation. Pure over injected
 * dependencies, so every path is tested with fakes; server.ts wires the real ones.
 *
 * The course's word list and the cache were already read when the word was saved
 * (_vocab_lookup, vocab_add, and 143's insert trigger for the meaning and the example); this runs
 * only for a word that came back without a translation, or, in the sweep, without either extra.
 *
 * - Nothing here ever blocks the word: a failure, a refusal or the daily cap leaves it saved and
 *   "translation pending", and the sweep tries again (at most 3 failed calls per phrase).
 * - A call that never answered gives its claim back (the cap counts paid answers); a call the
 *   model ran is recorded in the usage ledger, failures included (0207).
 * - The fill writes only while the word has no translation, so a learner's own survives; a
 *   meaning or example only into an empty field, and one that fails its rule is dropped, never
 *   truncated (lib/vocabulary/extras.ts, SQL again in 143).
 * - `off` touches nothing. The extras pass also needs VOCAB_EXTRAS_MODE on (0346 Decision 4).
 */

export type TranslationClaim =
  | { ok: true; claimId: number; phrase: string; phraseKey: string; context: string | null }
  | { ok: false; error: "not_found" | "not_needed" | "in_flight" | "bad_kind" }
  | { ok: false; error: "daily_cap"; retryAt: string };

/** An 'extras' claim (143): also the word's translation and where it came from. */
export type ExtrasClaim =
  | {
      ok: true;
      claimId: number;
      phrase: string;
      phraseKey: string;
      context: string | null;
      translation: string;
      translationSource: "author" | "ai" | "learner";
    }
  | { ok: false; error: "not_found" | "not_needed" | "in_flight" | "bad_kind" }
  | { ok: false; error: "daily_cap"; retryAt: string };

export type FillResult = { filled: boolean; cached: boolean; released: boolean };
export type ExtrasFillResult = { meaning: boolean; example: boolean; released: boolean };

export type TranslationStore = {
  claim(wordId: string): Promise<TranslationClaim>;
  /** translation null + model null: the call never answered; translation null + model: nothing usable. */
  fill(
    wordId: string,
    claimId: number,
    phraseKey: string,
    translation: string | null,
    model: string | null,
    meaning: string | null,
    example: string | null,
  ): Promise<FillResult>;
  pending(limit: number): Promise<string[]>;
  purgeClaims(): Promise<number>;
  claimExtras(wordId: string): Promise<ExtrasClaim>;
  /** model null: the call never answered (claim given back, one attempt counted). */
  fillExtras(wordId: string, claimId: number, phraseKey: string, meaning: string | null, example: string | null, model: string | null): Promise<ExtrasFillResult>;
  pendingExtras(limit: number): Promise<string[]>;
  /** List values that arrived after the word was saved, copied without a call; how many words changed. */
  extrasFromLists(limit: number): Promise<number>;
  /** Words with a translation and neither extra: the backfill's before and after figure. */
  countWithoutExtras(): Promise<number>;
};

export type TranslationDeps = {
  mode: VocabTranslationMode;
  extrasMode: VocabExtrasMode;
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

export type ExtrasOutcome =
  | { kind: "off" }
  | { kind: "skipped"; reason: "not_found" | "not_needed" | "in_flight" | "bad_kind" }
  | { kind: "capped"; retryAt: string }
  | { kind: "not_sent"; reason: "cyrillic" }
  | { kind: "done"; meaning: boolean; example: boolean }
  | { kind: "no_answer" }
  | { kind: "failed"; code: string };

/**
 * 0335: effort low, thinking off, no server-side fallback (Haiku has none). v3's answer is about
 * 50 output tokens (0346 runs table: 48.7 and 49.8 a call), so 384 leaves room.
 */
export const TRANSLATION_TUNING: CallTuning = { effort: "low", thinkingOff: true, fallback: false, maxTokens: 384 };

const STEP = "translate";
const EXTRAS_STEP = "extras";

/** Calls the model; a failure is recorded when it was paid for and comes back as its code. */
async function callModel(deps: TranslationDeps, step: string, user: string) {
  try {
    const res = await deps.call({
      model: deps.model,
      schema: TranslationAnswerSchema,
      system: await deps.instruction(),
      user,
      tuning: TRANSLATION_TUNING,
    });
    await recordSafely(deps.recordUsage, claudeEvent("vocab_translation", step, { model: res.model, tokens: tokensOf(res.usage) }, "ok"));
    return { ok: true as const, res };
  } catch (e) {
    if (e instanceof AnalysisStepError && e.spent) {
      await recordSafely(deps.recordUsage, claudeEvent("vocab_translation", step, e.spent, "failed"));
    }
    return { ok: false as const, code: e instanceof AnalysisStepError ? e.code : "unknown" };
  }
}

export async function translateWord(wordId: string, deps: TranslationDeps): Promise<TranslationOutcome> {
  if (deps.mode !== "on") return { kind: "off" };

  const claim = await deps.store.claim(wordId);
  if (!claim.ok) {
    if (claim.error === "daily_cap") return { kind: "capped", retryAt: claim.retryAt };
    return { kind: "skipped", reason: claim.error };
  }

  if (hasCyrillic(claim.phrase)) {
    await deps.store.fill(wordId, claim.claimId, claim.phraseKey, null, null, null, null);
    return { kind: "not_sent", reason: "cyrillic" };
  }

  const out = await callModel(deps, STEP, buildTranslationMessage(claim.phrase, claim.context));
  if (!out.ok) {
    await deps.store.fill(wordId, claim.claimId, claim.phraseKey, null, null, null, null);
    return { kind: "failed", code: out.code };
  }

  const translation = cleanTranslation(out.res.parsed);
  const meaning = translation === null ? null : cleanMeaning(out.res.parsed.meaning);
  const example = translation === null ? null : cleanExample(out.res.parsed.example, claim.phrase, claim.context);
  const fill = await deps.store.fill(wordId, claim.claimId, claim.phraseKey, translation, out.res.model, meaning, example);
  if (translation === null) return { kind: "no_answer" };
  return { kind: "done", translation, filled: fill.filled };
}

/**
 * The meaning and example for a word that already has a translation (VOC-013). The translation
 * goes with the call when it came from the course list or an earlier call, so the meaning matches
 * that sense; a learner's own never leaves (0346 Decision 1). The answer's translation is
 * discarded: the word keeps the one it has.
 */
export async function enrichWord(wordId: string, deps: TranslationDeps): Promise<ExtrasOutcome> {
  if (deps.mode !== "on" || deps.extrasMode !== "on") return { kind: "off" };

  const claim = await deps.store.claimExtras(wordId);
  if (!claim.ok) {
    if (claim.error === "daily_cap") return { kind: "capped", retryAt: claim.retryAt };
    return { kind: "skipped", reason: claim.error };
  }

  if (hasCyrillic(claim.phrase)) {
    await deps.store.fillExtras(wordId, claim.claimId, claim.phraseKey, null, null, null);
    return { kind: "not_sent", reason: "cyrillic" };
  }

  const known = claim.translationSource === "learner" ? null : claim.translation;
  const out = await callModel(deps, EXTRAS_STEP, buildTranslationMessage(claim.phrase, claim.context, known));
  if (!out.ok) {
    await deps.store.fillExtras(wordId, claim.claimId, claim.phraseKey, null, null, null);
    return { kind: "failed", code: out.code };
  }

  const meaning = cleanMeaning(out.res.parsed.meaning);
  const example = cleanExample(out.res.parsed.example, claim.phrase, claim.context);
  const fill = await deps.store.fillExtras(wordId, claim.claimId, claim.phraseKey, meaning, example, out.res.model);
  if (meaning === null && example === null) return { kind: "no_answer" };
  return { kind: "done", meaning: fill.meaning, example: fill.example };
}

export type ExtrasSweepSummary = {
  mode: VocabExtrasMode;
  copiedFromLists: number;
  /** Words with a translation and neither extra, before and after this run (null when off). */
  withoutBefore: number | null;
  withoutAfter: number | null;
  listed: number;
  outcomes: Record<ExtrasOutcome["kind"], number>;
};

export type SweepSummary = {
  mode: VocabTranslationMode;
  purgedClaims: number;
  listed: number;
  outcomes: Record<TranslationOutcome["kind"], number>;
  extras: ExtrasSweepSummary;
  /** The run stopped before the end of its lists (time). */
  stoppedEarly: boolean;
};

/** Words per nightly run; a full list waits for the next night (the 0319 shape). */
export const SWEEP_LIMIT = 200;
/** Extras calls per nightly run, after the translations (VOC-013's "a fixed number per run"). */
export const EXTRAS_SWEEP_LIMIT = 200;
/** List copies per run: no call, so more of them. */
export const EXTRAS_COPY_LIMIT = 2000;

const emptyExtras = (mode: VocabExtrasMode): ExtrasSweepSummary => ({
  mode,
  copiedFromLists: 0,
  withoutBefore: null,
  withoutAfter: null,
  listed: 0,
  outcomes: { off: 0, skipped: 0, capped: 0, not_sent: 0, done: 0, no_answer: 0, failed: 0 },
});

/**
 * The nightly sweep (the 0319 pattern): purge claims older than 48 hours and copy course-list
 * meanings and examples that arrived after a word was saved (database only, no provider: it runs
 * whatever the switches say); then, with VOCAB_TRANSLATION_MODE on, translate the oldest waiting
 * words one at a time, and with VOCAB_EXTRAS_MODE on too, fill the meaning and example of the
 * oldest words that have a translation and neither, until the lists or `budgetMs` run out. Re-running is harmless: a word already filled answers
 * not_needed, one in flight is skipped, and a copied value is not copied again.
 */
export async function runTranslationSweep(
  deps: TranslationDeps,
  options: { limit?: number; extrasLimit?: number; budgetMs: number; now: () => number },
): Promise<SweepSummary> {
  const outcomes: SweepSummary["outcomes"] = { off: 0, skipped: 0, capped: 0, not_sent: 0, done: 0, no_answer: 0, failed: 0 };
  const purgedClaims = await deps.store.purgeClaims();
  const extrasOn = deps.mode === "on" && deps.extrasMode === "on";
  const extras = emptyExtras(extrasOn ? "on" : "off");
  extras.copiedFromLists = await deps.store.extrasFromLists(EXTRAS_COPY_LIMIT);
  if (deps.mode !== "on") return { mode: deps.mode, purgedClaims, listed: 0, outcomes, extras, stoppedEarly: false };

  const start = options.now();
  const outOfTime = () => options.now() - start > options.budgetMs;
  let stoppedEarly = false;

  const ids = await deps.store.pending(options.limit ?? SWEEP_LIMIT);
  for (const id of ids) {
    if (outOfTime()) {
      stoppedEarly = true;
      break;
    }
    const out = await translateWord(id, deps);
    outcomes[out.kind] += 1;
  }

  if (extrasOn && !stoppedEarly) {
    extras.withoutBefore = await deps.store.countWithoutExtras();
    const extraIds = await deps.store.pendingExtras(options.extrasLimit ?? EXTRAS_SWEEP_LIMIT);
    extras.listed = extraIds.length;
    for (const id of extraIds) {
      if (outOfTime()) {
        stoppedEarly = true;
        break;
      }
      const out = await enrichWord(id, deps);
      extras.outcomes[out.kind] += 1;
    }
    extras.withoutAfter = await deps.store.countWithoutExtras();
  }

  return { mode: deps.mode, purgedClaims, listed: ids.length, outcomes, extras, stoppedEarly };
}
