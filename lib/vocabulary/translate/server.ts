import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createStructuredCaller } from "@/lib/claude/structuredCall";
import { createUsageRecorder } from "@/lib/costs/ledgerServer";
import { createAdminClient } from "@/lib/supabase/admin";
import { instructionBody } from "@/lib/voice/analysis/request";
import { parseVocabTranslationMode, vocabTranslationModel } from "./mode";
import { runTranslationSweep, translateWord, type TranslationClaim, type TranslationDeps, type TranslationStore } from "./pipeline";
import { TRANSLATION_INSTRUCTION_VERSION } from "./request";

/**
 * The real dependencies of pipeline.ts (VOC-003, docs/decisions/0335): migration 138's
 * service-role functions, Claude through the shared structured call, and the usage ledger.
 * Server only: it holds the service role and the key.
 *
 * `translateVocabWord` is the request path's entry, for the Save chip (VOC-005) to call after
 * vocab_add answers needs_translation; `sweepVocabTranslations` is the nightly cron's.
 */

const INSTRUCTION_FILE = join(process.cwd(), "prompts", "vocab-translation", `translate-${TRANSLATION_INSTRUCTION_VERSION}.md`);
let instructionCache: string | null = null;

/** Read from prompts/, which next.config's outputFileTracingIncludes ships with the routes. */
async function readInstruction(): Promise<string> {
  instructionCache ??= instructionBody(await readFile(INSTRUCTION_FILE, "utf8"));
  return instructionCache;
}

function rpcFailed(name: string, error: { message: string }): never {
  throw new Error(`${name}: ${error.message}`);
}

export function createTranslationStore(admin: SupabaseClient): TranslationStore {
  return {
    async claim(wordId): Promise<TranslationClaim> {
      const { data, error } = await admin.rpc("vocab_claim", { p_word: wordId, p_kind: "translation" });
      if (error) rpcFailed("vocab_claim", error);
      const r = data as Record<string, unknown>;
      if (r.ok === true) {
        return {
          ok: true,
          claimId: Number(r.claim_id),
          phrase: String(r.phrase),
          phraseKey: String(r.phrase_key),
          context: typeof r.context === "string" ? r.context : null,
        };
      }
      if (r.error === "daily_cap") return { ok: false, error: "daily_cap", retryAt: String(r.retry_at) };
      const known = ["not_found", "not_needed", "in_flight", "bad_kind"] as const;
      const err = known.find((k) => k === r.error);
      if (!err) throw new Error(`vocab_claim: unexpected answer ${String(r.error)}`);
      return { ok: false, error: err };
    },

    async fill(wordId, claimId, phraseKey, translation, model) {
      const { data, error } = await admin.rpc("vocab_fill_translation", {
        p_word: wordId,
        p_claim: claimId,
        p_phrase_key: phraseKey,
        p_translation: translation,
        p_model: model,
      });
      if (error) rpcFailed("vocab_fill_translation", error);
      const r = data as Record<string, unknown>;
      if (r.ok !== true) throw new Error(`vocab_fill_translation: ${String(r.error)}`);
      return { filled: r.filled === true, cached: r.cached === true, released: r.released === true };
    },

    async pending(limit) {
      const { data, error } = await admin.rpc("vocab_pending_translations", { p_limit: limit });
      if (error) rpcFailed("vocab_pending_translations", error);
      return (data as unknown[]).map(String);
    },

    async purgeClaims() {
      const { data, error } = await admin.rpc("vocab_purge_claims");
      if (error) rpcFailed("vocab_purge_claims", error);
      return Number(data);
    },
  };
}

function realDeps(admin: SupabaseClient): TranslationDeps {
  return {
    mode: parseVocabTranslationMode(process.env.VOCAB_TRANSLATION_MODE),
    store: createTranslationStore(admin),
    call: createStructuredCaller({ apiKey: process.env.ANTHROPIC_API_KEY }),
    model: vocabTranslationModel(),
    instruction: readInstruction,
    recordUsage: createUsageRecorder(admin),
  };
}

export async function translateVocabWord(wordId: string) {
  return translateWord(wordId, realDeps(createAdminClient()));
}

export async function sweepVocabTranslations(budgetMs: number) {
  return runTranslationSweep(realDeps(createAdminClient()), { budgetMs, now: () => Date.now() });
}
