import { createStructuredCaller, type StructuredUsage } from "../../claude/structuredCall";
import {
  FinalAnalysisSchema,
  InterimAnalysisSchema,
  FirstAnalysisSchema,
  FirstAnalysisV3Schema,
  type RawAnalysis,
  type VoiceAnalysisInstruction,
} from "./schema";

/**
 * The analysis call (VOICE-012, docs/decisions/0156 "Claude output", 0182). Shaped by what
 * VOICE-009 measured: `messages.parse` with a Zod output format, the instruction as a cached
 * system block, the transcript as data in the user message, effort `high` (Decision 4: `low`
 * made five times the doubtful corrections), and the server-side refusal fallback.
 *
 * The client is built on the first call, not on import: a route that imports this module
 * must still load when ANTHROPIC_API_KEY is absent (the pipeline checks the mode first, and
 * `off` never reaches here).
 */

export const DEFAULT_VOICE_ANALYSIS_MODEL = "claude-sonnet-5-5";

/**
 * VOICE_ANALYSIS_MODEL is the card's name for it; ANTHROPIC_MODEL_VOICE is the one 0182
 * Decision 9 told the owner to set, so it is read too. Either way the model is data, not a
 * constant: a retired model id is a changed variable, not a deploy.
 */
export function voiceAnalysisModel(env: Record<string, string | undefined> = process.env): string {
  return env.VOICE_ANALYSIS_MODEL?.trim() || env.ANTHROPIC_MODEL_VOICE?.trim() || DEFAULT_VOICE_ANALYSIS_MODEL;
}

/** Stored in voice_analyses.usage. Tokens only; what they cost is a calculation, not a fact. */
export type ClaudeUsage = StructuredUsage;

export type ClaudeAnalysis = { raw: RawAnalysis; model: string; usage: ClaudeUsage };

export type ClaudeAnalyser = {
  /**
   * `taskFit`: the instruction asks for `task_fit` (first-v3, docs/decisions/0262), so the output
   * format is FirstAnalysisV3Schema. Absent or false: v2's schema, unchanged.
   */
  analyse(input: { kind: VoiceAnalysisInstruction; system: string; user: string; taskFit?: boolean }): Promise<ClaudeAnalysis>;
};

export function createClaudeAnalyser(options: {
  apiKey?: string;
  model?: string;
  fetchFn?: typeof fetch;
}): ClaudeAnalyser {
  const call = createStructuredCaller({ apiKey: options.apiKey, fetchFn: options.fetchFn });

  return {
    async analyse({ kind, system, user, taskFit = false }) {
      const model = options.model ?? voiceAnalysisModel();
      const schema =
        kind === "first"
          ? taskFit
            ? FirstAnalysisV3Schema
            : FirstAnalysisSchema
          : kind === "interim"
            ? InterimAnalysisSchema
            : FinalAnalysisSchema;
      const res = await call({ model, schema, system, user });
      return { raw: res.parsed as RawAnalysis, model: res.model, usage: res.usage };
    },
  };
}
