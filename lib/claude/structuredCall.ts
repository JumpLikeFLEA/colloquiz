import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import type { TokenUsage } from "../costs/usageEvent";
import { AnalysisStepError, isTransientStatus } from "../voice/analysis/errors";

/**
 * One structured-output Claude call, shared by the voice analysis (VOICE-012, 0182) and the
 * AI check on writing (WRITE-008, docs/decisions/0313 Decision 9). Moved out of
 * lib/voice/analysis/claude.ts unchanged: `beta.messages.parse` with a Zod output format, the
 * instruction as a cached system block, the learner's material as data in the user message,
 * effort `high`, and the server-side refusal fallback. Every failure is an AnalysisStepError,
 * and one the model ran carries `spent`, so the usage ledger still records it.
 *
 * `tuning` (VOC-003, docs/decisions/0335) lets a small call run cheaper: effort `low`, thinking
 * off, no server-side fallback (Claude Haiku 5.5 has none) and a smaller output cap. Left out,
 * every call is exactly what it was.
 *
 * The client is built on the first call, not on import: a route that imports this must still
 * load when ANTHROPIC_API_KEY is absent.
 */

export type CallTuning = {
  effort: "low" | "high";
  /** `thinking: { type: "disabled" }`, which Haiku 5.5 accepts at effort high or below. */
  thinkingOff: boolean;
  /** The server-side refusal fallback; off for a model that has none. */
  fallback: boolean;
  maxTokens: number;
};

const DEFAULT_TUNING: CallTuning = { effort: "high", thinkingOff: false, fallback: true, maxTokens: 8000 };

export type StructuredUsage = TokenUsage & {
  effort: CallTuning["effort"];
  stopReason: string | null;
  /** The server-side fallback model answered instead of the one asked for. */
  fallbackRan: boolean;
};

export type StructuredResult<T> = { parsed: T; model: string; usage: StructuredUsage };

export type StructuredCaller = <S extends z.ZodType>(input: {
  model: string;
  schema: S;
  system: string;
  user: string;
  tuning?: CallTuning;
}) => Promise<StructuredResult<z.infer<S>>>;

// The default output cap: a cut-off answer is cut off; 0182 measured at most 2,501 output
// tokens (600 s take).

export function createStructuredCaller(options: { apiKey?: string; fetchFn?: typeof fetch }): StructuredCaller {
  let client: Anthropic | null = null;
  const getClient = () => {
    client ??= new Anthropic({ apiKey: options.apiKey, fetch: options.fetchFn });
    return client;
  };

  return async ({ model, schema, system, user, tuning = DEFAULT_TUNING }) => {
    let res;
    try {
      res = await getClient().beta.messages.parse({
        model,
        max_tokens: tuning.maxTokens,
        // The "default" form is newer than this SDK's types (0.104.1 types the array form
        // only); the API accepted it on all 32 bench calls (0182 Decision 11). Drop the
        // cast when the SDK catches up.
        ...(tuning.fallback
          ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as unknown as undefined }
          : {}),
        ...(tuning.thinkingOff ? { thinking: { type: "disabled" as const } } : {}),
        system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
        messages: [{ role: "user", content: user }],
        output_config: { effort: tuning.effort, format: betaZodOutputFormat(schema) },
      });
    } catch (e) {
      // `parse` throws, rather than returning, when the text it was handed is not the
      // schema's JSON: a cut-off answer, an answer that breaks the schema, and a refusal
      // that came with words all land here (probed on SDK 0.104.1 with canned responses;
      // a refusal with no content is the one that returns, below). The stop reason is
      // lost, so all of them are `llm_unparsable`. None is retried: the same input would
      // fail the same way, and a retry per status poll would be a cost loop.
      if (e instanceof Anthropic.APIConnectionError) {
        throw new AnalysisStepError("Claude connection failed", "llm_network", true);
      }
      if (e instanceof Anthropic.APIError) {
        // The SDK already retried 429 and 5xx before throwing.
        const status = e.status;
        throw new AnalysisStepError(
          "Claude request failed",
          status ? `llm_http_${status}` : "llm_http",
          status === undefined || isTransientStatus(status),
        );
      }
      if (e instanceof Error && e.message.startsWith("Failed to parse structured output")) {
        // The model ran, but `parse` dropped the response and its usage with it: the ledger
        // records a call of unknown size (0207 Decision 4).
        throw new AnalysisStepError("Claude answer was not the schema's JSON", "llm_unparsable", false, {
          model,
          tokens: null,
        });
      }
      throw new AnalysisStepError("Claude call failed", "llm_unknown", true);
    }

    const u = res.usage;
    const tokens: TokenUsage = {
      inputTokens: u.input_tokens,
      outputTokens: u.output_tokens,
      cacheWriteTokens: u.cache_creation_input_tokens ?? 0,
      cacheReadTokens: u.cache_read_input_tokens ?? 0,
    };
    // The send goes back to the learner for these (voice_analysis_fail); the call was paid
    // for all the same, so its usage travels on the error to the ledger.
    const spent = { model: res.model, tokens };
    if (res.stop_reason === "refusal") throw new AnalysisStepError("Claude refused", "llm_refusal", false, spent);
    if (res.stop_reason === "max_tokens") throw new AnalysisStepError("Claude answer cut off", "llm_max_tokens", false, spent);
    if (!res.parsed_output) throw new AnalysisStepError("Claude answer did not match the schema", "llm_unparsable", false, spent);

    return {
      parsed: res.parsed_output as z.infer<typeof schema>,
      model: res.model,
      usage: {
        ...tokens,
        effort: tuning.effort,
        stopReason: res.stop_reason,
        fallbackRan: (u as { iterations?: { type: string }[] }).iterations?.some((i) => i.type === "fallback_message") ?? false,
      },
    };
  };
}
