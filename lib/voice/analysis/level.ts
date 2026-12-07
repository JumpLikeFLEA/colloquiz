import { CEFR_LEVELS, type CefrLevel } from "../../courseLevels";
import { VOICE_ANALYSIS_INSTRUCTION_VERSIONS } from "./instructions";
import { MAX_ERRORS, type VoiceAnalysisInstruction } from "./schema";

/**
 * The level an analysis is pitched at (docs/decisions/0261 Decision 7). The instructions are
 * written for A2, B1 and B2, the audience's range (docs/handoff.md, "Audience and language"),
 * so a course outside it is pitched at the nearest end: A1 as A2, C1 and C2 as B2. B1+ is pitched at
 * B1 (docs/decisions/0294): the lenient side, so B2's stricter bar never meets a B1+ learner.
 */
export const ANALYSIS_LEVELS = ["A2", "B1", "B2"] as const;
export type AnalysisLevel = (typeof ANALYSIS_LEVELS)[number];

const MAP: Record<CefrLevel, AnalysisLevel> = { A1: "A2", A2: "A2", B1: "B1", "B1+": "B1", B2: "B2", C1: "B2", C2: "B2" };

/** `courses.level` to the analysis level. Anything that is not a CEFR level (a failed read) gives null. */
export function analysisLevel(courseLevel: unknown): AnalysisLevel | null {
  return typeof courseLevel === "string" && (CEFR_LEVELS as readonly string[]).includes(courseLevel)
    ? MAP[courseLevel as CefrLevel]
    : null;
}

/** What an instruction version reads and returns, beyond what v1 did (0261 Decision 3, 0262 Decision 5). */
export type InstructionFeatures = {
  /** Sent `<course_level>`: every version after v1. */
  readsLevel: boolean;
  /** Sent `<lesson>` (title, description, section headings): first from v3. */
  readsLesson: boolean;
  /** Asked for `task_fit` and given FirstAnalysisV3Schema: first from v3. */
  taskFit: boolean;
  /** How many errors the validator keeps; null for no cap (every v2 and v1 file). */
  maxErrors: number | null;
};

/**
 * The features of `kind` at `version` (the live one when absent; the bench passes a draft's). An
 * unreadable label gets none, which is v1's shape: a draft label never enables a feature by accident.
 */
export function instructionFeatures(
  kind: VoiceAnalysisInstruction,
  version: string = VOICE_ANALYSIS_INSTRUCTION_VERSIONS[kind],
): InstructionFeatures {
  const n = Number(/^v(\d+)$/.exec(version)?.[1] ?? NaN);
  const readable = Number.isInteger(n);
  const firstV3 = readable && kind === "first" && n >= 3;
  return {
    readsLevel: readable && n > 1,
    readsLesson: firstV3,
    taskFit: firstV3,
    maxErrors: firstV3 ? MAX_ERRORS : null,
  };
}

/**
 * Whether the live instruction for a kind reads `<course_level>`. The v1 files predate it and
 * say "A2 to B2", so they are sent no level: a v1 row stays exactly what v1 was benched on.
 * Every version after v1 reads it (0261 Decision 3).
 */
export function instructionReadsLevel(kind: VoiceAnalysisInstruction): boolean {
  return instructionFeatures(kind).readsLevel;
}
