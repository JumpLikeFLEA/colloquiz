import { CEFR_LEVELS, type CefrLevel } from "../../courseLevels";
import { VOICE_ANALYSIS_INSTRUCTION_VERSIONS } from "./instructions";
import type { VoiceAnalysisInstruction } from "./schema";

/**
 * The level an analysis is pitched at (docs/decisions/0261 Decision 7). The instructions are
 * written for A2, B1 and B2, the audience's range (docs/handoff.md, "Audience and language"),
 * so a course outside it is pitched at the nearest end: A1 as A2, C1 and C2 as B2.
 */
export const ANALYSIS_LEVELS = ["A2", "B1", "B2"] as const;
export type AnalysisLevel = (typeof ANALYSIS_LEVELS)[number];

const MAP: Record<CefrLevel, AnalysisLevel> = { A1: "A2", A2: "A2", B1: "B1", B2: "B2", C1: "B2", C2: "B2" };

/** `courses.level` to the analysis level. Anything that is not a CEFR level (a failed read) gives null. */
export function analysisLevel(courseLevel: unknown): AnalysisLevel | null {
  return typeof courseLevel === "string" && (CEFR_LEVELS as readonly string[]).includes(courseLevel)
    ? MAP[courseLevel as CefrLevel]
    : null;
}

/**
 * Whether the live instruction for a kind reads `<course_level>`. The v1 files predate it and
 * say "A2 to B2", so they are sent no level: a v1 row stays exactly what v1 was benched on.
 * Every version after v1 reads it (0261 Decision 3).
 */
export function instructionReadsLevel(kind: VoiceAnalysisInstruction): boolean {
  const n = Number(/^v(\d+)$/.exec(VOICE_ANALYSIS_INSTRUCTION_VERSIONS[kind])?.[1] ?? NaN);
  return Number.isInteger(n) && n > 1;
}
