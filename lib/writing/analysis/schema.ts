import { z } from "zod";
import { ANALYSIS_LEVELS, type AnalysisLevel } from "../../voice/analysis/level";
import { ERROR_CATEGORIES, TASK_FITS, type TaskFit } from "../../voice/analysis/schema";

/**
 * The AI check on a writing task (WRITE-008, docs/decisions/0313 Decision 8). Two layers, as for
 * voice (lib/voice/analysis/schema.ts):
 *
 * - `WritingCheckOutputSchema` is the MODEL's output, handed to `messages.parse`. Nothing in it is
 *   trusted.
 * - `StoredWritingCheck` is what validate.ts builds from it and what lands in
 *   writing_checks.result: only quotes found verbatim in the text the learner checked, each with
 *   its offsets.
 *
 * The fields mirror prompts/writing-analysis/check-<version>.md (CHECK_INSTRUCTION_VERSION); change a
 * field and the instruction together, and ship the pair as a new version file.
 */

export { ERROR_CATEGORIES, TASK_FITS, type TaskFit };
export type ErrorCategory = (typeof ERROR_CATEGORIES)[number];

/** The live instruction file: prompts/writing-analysis/check-<version>.md. */
export const CHECK_INSTRUCTION_VERSION = "v1";
export const checkPromptVersion = (version: string = CHECK_INSTRUCTION_VERSION) => `check-${version}`;

const Quote = z.string().describe("Copied character for character from <answer>");

/** `task_fit` comes first, so the model decides whether the text answers the task before praising it (0262). */
export const WritingCheckOutputSchema = z.object({
  task_fit: z.enum(TASK_FITS),
  summary: z.string(),
  strengths: z.array(z.object({ quote: Quote, note: z.string() })),
  errors: z.array(
    z.object({
      quote: Quote,
      correction: z.string(),
      category: z.enum(ERROR_CATEGORIES),
      explanation: z.string(),
    }),
  ),
  main_error: z.number().int().nullable(),
  expressions_used: z.array(z.object({ expression: z.string(), quote: Quote })),
  improved: z.string(),
  goal: z.string(),
});
export type RawWritingCheck = z.infer<typeof WritingCheckOutputSchema>;

export type Span = { start: number; end: number };

export type StoredWritingCheck = {
  v: 1;
  taskFit: TaskFit;
  summary: string;
  strengths: { quote: string; span: Span; note: string }[];
  errors: { quote: string; span: Span; correction: string; category: ErrorCategory; explanation: string }[];
  /** An index into `errors`, or null. */
  mainError: number | null;
  expressions: { expression: string; quote: string; span: Span }[];
  /** The learner's text, minimally corrected; empty when the model gave none or the text is off task. */
  improved: string;
  goal: string;
  level: AnalysisLevel | null;
};

export { ANALYSIS_LEVELS };
