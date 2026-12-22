import { googleSpeechEvent, recordSafely, type RecordUsage } from "../../costs/usageEvent";
import { isPrivateClipPath, usesSharedClip } from "./clipPath";
import type { VocabSpeechMode } from "./mode";
import { billedCharacters, speakable, type SpeechAnswer } from "./request";

/**
 * One Vocabulary word's pronunciation, and the nightly sweep (VOC-004, docs/decisions/0350,
 * migration 144). Pure over injected dependencies, so every path is tested with fakes; server.ts
 * wires the real ones.
 *
 * - A `lesson_text` word whose phrase is already voiced (by anyone) is filled from the shared
 *   record: no claim, no call (0332 section 5.4).
 * - Otherwise: claim a place under the learner's 50-a-day speech cap, call Google, upload the MP3
 *   (shared path or a new private one, 0332 4.4), fill the word, record the characters.
 * - Nothing here ever blocks the word: a failure, a refusal or the cap leaves it without ▶. A
 *   failure releases the claim and counts one attempt; the sweep stops after 3 (owner,
 *   2026-12-22).
 * - A private upload the word no longer wants (it was edited, deleted or filled meanwhile) is
 *   removed at once; the orphan sweep is the backstop.
 * - `off` touches nothing.
 */

export type SpeechWord = { phrase: string; phraseKey: string; origin: string; fitsRule: boolean; audioKey: string | null };

export type SpeechClaim =
  | { ok: true; claimId: number; phrase: string; phraseKey: string; origin: string }
  | { ok: false; error: "not_found" | "not_needed" | "in_flight" | "bad_kind" }
  | { ok: false; error: "daily_cap"; retryAt: string };

export type SpeechFill = "released" | "filled" | "done" | "stale" | "bad_path" | "bad_bytes";

export type SpeechStore = {
  word(wordId: string): Promise<SpeechWord | null>;
  /** The shared clip already recorded for this phrase and voice. */
  audioFor(phraseKey: string, voice: string): Promise<string | null>;
  claim(wordId: string): Promise<SpeechClaim>;
  /** path null: the generation failed (the claim, if any, is released and one attempt counted). */
  fill(wordId: string, claimId: number | null, phraseKey: string, voice: string, path: string | null, bytes: number | null): Promise<SpeechFill>;
  pending(limit: number): Promise<string[]>;
  orphans(limit: number): Promise<string[]>;
};

export type ClipStorage = {
  upload(path: string, audio: Uint8Array): Promise<void>;
  remove(paths: string[]): Promise<void>;
};

export type SpeechDeps = {
  mode: VocabSpeechMode;
  voice: string;
  store: SpeechStore;
  storage: ClipStorage;
  synthesize(text: string): Promise<SpeechAnswer>;
  /** clipPath.ts's, injected so the paths are fixed in tests. */
  sharedPath(phraseKey: string, voice: string): string;
  newPrivatePath(): string;
  recordUsage: RecordUsage;
};

export type SpeechOutcome =
  | { kind: "off" }
  | { kind: "skipped"; reason: "not_found" | "not_needed" | "in_flight" | "bad_kind" | "stale" }
  | { kind: "not_sent"; reason: "unspeakable" }
  | { kind: "capped"; retryAt: string }
  | { kind: "reused"; path: string }
  | { kind: "done"; path: string }
  | { kind: "failed"; error: string; status: number | null };

async function dropPrivate(deps: SpeechDeps, path: string) {
  if (!isPrivateClipPath(path)) return;
  try {
    await deps.storage.remove([path]);
  } catch (e) {
    // The orphan sweep removes it later.
    console.error("vocab speech: removing an unused clip failed:", e instanceof Error ? e.message : "error");
  }
}

export async function voiceWord(wordId: string, deps: SpeechDeps): Promise<SpeechOutcome> {
  if (deps.mode !== "on") return { kind: "off" };

  const word = await deps.store.word(wordId);
  if (!word) return { kind: "skipped", reason: "not_found" };
  if (!word.fitsRule || word.audioKey !== null) return { kind: "skipped", reason: "not_needed" };
  if (!speakable(word.phrase)) return { kind: "not_sent", reason: "unspeakable" };

  const shared = usesSharedClip(word.origin);
  if (shared) {
    const existing = await deps.store.audioFor(word.phraseKey, deps.voice);
    if (existing) {
      const fill = await deps.store.fill(wordId, null, word.phraseKey, deps.voice, existing, null);
      if (fill === "filled" || fill === "done") return { kind: "reused", path: existing };
      return { kind: "skipped", reason: "stale" };
    }
  }

  const claim = await deps.store.claim(wordId);
  if (!claim.ok) {
    if (claim.error === "daily_cap") return { kind: "capped", retryAt: claim.retryAt };
    return { kind: "skipped", reason: claim.error };
  }

  const answer = await deps.synthesize(claim.phrase);
  if (!answer.ok) {
    await deps.store.fill(wordId, claim.claimId, claim.phraseKey, deps.voice, null, null);
    return { kind: "failed", error: answer.error, status: answer.status };
  }
  await recordSafely(deps.recordUsage, googleSpeechEvent(deps.voice, billedCharacters(claim.phrase), "ok"));

  // The claim's origin is the word's at claim time; the fill re-checks it.
  const path = usesSharedClip(claim.origin) ? deps.sharedPath(claim.phraseKey, deps.voice) : deps.newPrivatePath();
  try {
    await deps.storage.upload(path, answer.audio);
  } catch (e) {
    await deps.store.fill(wordId, claim.claimId, claim.phraseKey, deps.voice, null, null);
    return { kind: "failed", error: `upload: ${e instanceof Error ? e.message : "error"}`, status: null };
  }

  const fill = await deps.store.fill(wordId, claim.claimId, claim.phraseKey, deps.voice, path, answer.audio.length);
  if (fill === "filled") return { kind: "done", path };
  await dropPrivate(deps, path);
  if (fill === "done" || fill === "stale") return { kind: "skipped", reason: fill === "done" ? "not_needed" : "stale" };
  return { kind: "failed", error: fill, status: null };
}

export type SpeechSweepSummary = {
  mode: VocabSpeechMode;
  listed: number;
  outcomes: Record<SpeechOutcome["kind"], number>;
  /** Google's error statuses and how often, never a phrase (owner, 2026-12-22). */
  errors: Record<string, number>;
  orphansRemoved: number;
  stoppedEarly: boolean;
};

/** Words per nightly run; the rest wait for the next night (the 0319 shape). */
export const SPEECH_SWEEP_LIMIT = 200;
/** Orphaned private clips removed per run. */
export const ORPHAN_LIMIT = 500;

/**
 * The nightly sweep: with VOCAB_SPEECH_MODE on, voice the oldest waiting words one at a time
 * until the list or `budgetMs` runs out; then, whatever the switch, remove private clips that no
 * word references (storage only, no provider). Re-running is harmless: a voiced word answers
 * not_needed and an orphan is listed only while it exists.
 */
export async function runSpeechSweep(
  deps: SpeechDeps,
  options: { limit?: number; orphanLimit?: number; budgetMs: number; now: () => number },
): Promise<SpeechSweepSummary> {
  const outcomes: SpeechSweepSummary["outcomes"] = { off: 0, skipped: 0, not_sent: 0, capped: 0, reused: 0, done: 0, failed: 0 };
  const errors: Record<string, number> = {};
  const start = options.now();
  const outOfTime = () => options.now() - start > options.budgetMs;
  let stoppedEarly = false;
  let listed = 0;

  if (deps.mode === "on") {
    const ids = await deps.store.pending(options.limit ?? SPEECH_SWEEP_LIMIT);
    listed = ids.length;
    for (const id of ids) {
      if (outOfTime()) {
        stoppedEarly = true;
        break;
      }
      const out = await voiceWord(id, deps);
      outcomes[out.kind] += 1;
      if (out.kind === "failed") errors[out.error] = (errors[out.error] ?? 0) + 1;
    }
  }

  let orphansRemoved = 0;
  if (!stoppedEarly) {
    const orphans = (await deps.store.orphans(options.orphanLimit ?? ORPHAN_LIMIT)).filter(isPrivateClipPath);
    if (orphans.length > 0) {
      await deps.storage.remove(orphans);
      orphansRemoved = orphans.length;
    }
  }

  return { mode: deps.mode, listed, outcomes, errors, orphansRemoved, stoppedEarly };
}
