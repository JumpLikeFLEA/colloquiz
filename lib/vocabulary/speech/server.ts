import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createUsageRecorder } from "@/lib/costs/ledgerServer";
import { createAdminClient } from "@/lib/supabase/admin";
import { isPrivateClipPath, newPrivateClipPath, sharedClipPath } from "./clipPath";
import { VOCAB_AUDIO_BUCKET } from "./clipUrl";
import { parseVocabSpeechMode, VOCAB_VOICE } from "./mode";
import { runSpeechSweep, voiceWord, type ClipStorage, type SpeechClaim, type SpeechDeps, type SpeechFill, type SpeechStore } from "./pipeline";
import { buildSpeechRequest, readSpeechAnswer, SPEECH_ENDPOINT, type SpeechAnswer } from "./request";

/**
 * The real dependencies of pipeline.ts (VOC-004, docs/decisions/0350): migration 144's
 * service-role functions, the `vocab-audio` bucket, Google over `fetch` (no npm package) with
 * GOOGLE_TTS_API_KEY in the `X-Goog-Api-Key` header, and the usage ledger. Server only: it holds
 * the service role and the key.
 *
 * - `voiceVocabWord`: the request path's entry, called through `after()` once a word is saved
 *   or edited without a clip.
 * - `sweepVocabSpeech`: the nightly cron's.
 * - `removeVocabClips`: removes private clips when their word or account is deleted (a shared
 *   path is ignored).
 */

function rpcFailed(name: string, error: { message: string }): never {
  throw new Error(`${name}: ${error.message}`);
}

const FILL_ANSWERS: SpeechFill[] = ["released", "filled", "done", "stale", "bad_path", "bad_bytes"];

export function createSpeechStore(admin: SupabaseClient): SpeechStore {
  return {
    async word(wordId) {
      const { data, error } = await admin
        .from("vocab_words")
        .select("phrase, phrase_key, origin, fits_rule, audio_key")
        .eq("id", wordId)
        .maybeSingle();
      if (error) rpcFailed("read vocab_words", error);
      if (!data) return null;
      return {
        phrase: String(data.phrase),
        phraseKey: String(data.phrase_key),
        origin: String(data.origin),
        fitsRule: data.fits_rule === true,
        audioKey: typeof data.audio_key === "string" ? data.audio_key : null,
      };
    },

    async audioFor(phraseKey, voice) {
      const { data, error } = await admin.rpc("vocab_audio_for", { p_phrase_key: phraseKey, p_voice: voice });
      if (error) rpcFailed("vocab_audio_for", error);
      return typeof data === "string" ? data : null;
    },

    async claim(wordId): Promise<SpeechClaim> {
      const { data, error } = await admin.rpc("vocab_claim", { p_word: wordId, p_kind: "speech" });
      if (error) rpcFailed("vocab_claim", error);
      const r = data as Record<string, unknown>;
      if (r.ok === true) {
        return { ok: true, claimId: Number(r.claim_id), phrase: String(r.phrase), phraseKey: String(r.phrase_key), origin: String(r.origin) };
      }
      if (r.error === "daily_cap") return { ok: false, error: "daily_cap", retryAt: String(r.retry_at) };
      const known = ["not_found", "not_needed", "in_flight", "bad_kind"] as const;
      const err = known.find((k) => k === r.error);
      if (!err) throw new Error(`vocab_claim: unexpected answer ${String(r.error)}`);
      return { ok: false, error: err };
    },

    async fill(wordId, claimId, phraseKey, voice, path, bytes) {
      const { data, error } = await admin.rpc("vocab_fill_audio", {
        p_word: wordId,
        p_claim: claimId,
        p_phrase_key: phraseKey,
        p_voice: voice,
        p_path: path,
        p_bytes: bytes,
      });
      if (error) rpcFailed("vocab_fill_audio", error);
      const r = data as Record<string, unknown>;
      const answer = (r.ok === true ? r.result : r.error) as SpeechFill;
      if (!FILL_ANSWERS.includes(answer)) throw new Error(`vocab_fill_audio: unexpected answer ${String(answer)}`);
      return answer;
    },

    async pending(limit) {
      const { data, error } = await admin.rpc("vocab_pending_audio", { p_limit: limit });
      if (error) rpcFailed("vocab_pending_audio", error);
      return (data as unknown[]).map(String);
    },

    async orphans(limit) {
      const { data, error } = await admin.rpc("vocab_orphan_audio", { p_limit: limit });
      if (error) rpcFailed("vocab_orphan_audio", error);
      return (data as unknown[]).map(String);
    },
  };
}

export function createClipStorage(admin: SupabaseClient): ClipStorage {
  const bucket = () => admin.storage.from(VOCAB_AUDIO_BUCKET);
  return {
    async upload(path, audio) {
      // A shared path is the same clip for the same phrase, so overwriting is harmless (a stale
      // upload left unrecorded, 0350 "Built"); a private path is new every time.
      const { error } = await bucket().upload(path, audio, { contentType: "audio/mpeg", upsert: true, cacheControl: "31536000" });
      if (error) throw new Error(error.message);
    },
    async remove(paths) {
      if (paths.length === 0) return;
      const { error } = await bucket().remove(paths);
      if (error) throw new Error(error.message);
    },
  };
}

export async function synthesizeWithGoogle(text: string, voice: string, key = process.env.GOOGLE_TTS_API_KEY): Promise<SpeechAnswer> {
  if (!key) return { ok: false, status: null, error: "no_key" };
  try {
    const res = await fetch(SPEECH_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key },
      body: JSON.stringify(buildSpeechRequest(text, voice)),
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
    return readSpeechAnswer(res.status, await res.json().catch(() => null));
  } catch (e) {
    return { ok: false, status: null, error: e instanceof Error ? e.name : "network" };
  }
}

function realDeps(admin: SupabaseClient): SpeechDeps {
  return {
    mode: parseVocabSpeechMode(process.env.VOCAB_SPEECH_MODE),
    voice: VOCAB_VOICE,
    store: createSpeechStore(admin),
    storage: createClipStorage(admin),
    synthesize: (text) => synthesizeWithGoogle(text, VOCAB_VOICE),
    sharedPath: sharedClipPath,
    newPrivatePath: newPrivateClipPath,
    recordUsage: createUsageRecorder(admin),
  };
}

export async function voiceVocabWord(wordId: string) {
  return voiceWord(wordId, realDeps(createAdminClient()));
}

export async function sweepVocabSpeech(budgetMs: number) {
  return runSpeechSweep(realDeps(createAdminClient()), { budgetMs, now: () => Date.now() });
}

/** Private clips only; failures are logged, and the nightly orphan sweep removes what is left. */
export async function removeVocabClips(paths: (string | null | undefined)[]) {
  const own = paths.filter(isPrivateClipPath);
  if (own.length === 0) return;
  try {
    await createClipStorage(createAdminClient()).remove(own);
  } catch (e) {
    console.error("vocab speech: removing clips failed:", e instanceof Error ? e.message : "error");
  }
}
