import * as z from "../zod";
import { InlineContentSchema } from "./inline";

/**
 * Task blocks — the third block kind beside theory and practice (VOICE-003,
 * docs/decisions/0100). A task is reviewed by a person and never scored
 * (docs/handoff.md, "Item types": voice tasks are not an item type), so it
 * never passes through `parseItem`, never reaches `aggregateLessonScore`,
 * and is not counted by `countPracticeBlocks` — the lesson score, the item
 * count and "completion = every lesson attempted" are untouched by it.
 *
 * `voice` and `writing` (WRITE-001, docs/decisions/0225) are the task types.
 * The `type` discriminator is how a further human-reviewed task avoids a new
 * `kind`.
 *
 * Strict, like every theory block: an unrecognized field is a parse error.
 */

export const TASK_BLOCK_TYPES = ["voice", "writing"] as const;

/** Which end of a cohort course this recording belongs to, for the
 * before/after screen (COH-005). At most one of each per course, enforced at
 * publish (lib/lessons/voiceCompare.ts). Absent on an ordinary weekly task. */
export const VOICE_COMPARE_SLOTS = ["before", "interim", "after"] as const;
export type VoiceCompareSlot = (typeof VOICE_COMPARE_SLOTS)[number];

/** Bounds on a recording's length. The lower bound stops a typo ("3" meant
 * as minutes); the upper one keeps a take inside the bucket limit VOICE-004
 * derives from it (0097: ~240 KB per minute at 32 kbps). */
export const VOICE_MIN_SECONDS = 15;
export const VOICE_MAX_SECONDS = 600;
/** The editor's default for a new block — a product call, not a measurement
 * (0097 "Max duration"; chosen in docs/decisions/0100). */
export const VOICE_DEFAULT_SECONDS = 180;

/** "Expressions to listen for" (AUTH-020, docs/decisions/0156 Decision 8): the
 * lesson's chunks the voice analysis looks for in the transcript. Bounds keep
 * the instruction short and a line a phrase, not a paragraph. 24 since
 * 2026-11-22 (0186 "Revised"): a final task may list every phrase of a
 * four-episode course; 12 was the card's number, not a measurement. */
export const VOICE_LISTEN_FOR_MAX_ITEMS = 24;
export const VOICE_LISTEN_FOR_MAX_LENGTH = 60;

const ListenForSchema = z
  .array(
    z
      .string()
      .trim()
      .min(1, "An expression cannot be empty.")
      .max(VOICE_LISTEN_FOR_MAX_LENGTH, `An expression is at most ${VOICE_LISTEN_FOR_MAX_LENGTH} characters.`),
  )
  .max(VOICE_LISTEN_FOR_MAX_ITEMS, `List at most ${VOICE_LISTEN_FOR_MAX_ITEMS} expressions.`)
  .refine((items) => new Set(items).size === items.length, {
    message: "Each expression can be listed once.",
  });

export const VoiceTaskBlockSchema = z
  .strictObject({
    id: z.string().min(1),
    kind: z.literal("task"),
    type: z.literal("voice"),
    /** What the learner is asked to say. Inline content, like a theory
     * block's text, so the partner can emphasise a phrase. A run may hold line
     * breaks, so two situations in one task can sit on lines of their own
     * (docs/decisions/0224). */
    prompt: InlineContentSchema,
    maxSeconds: z.number().int().min(VOICE_MIN_SECONDS).max(VOICE_MAX_SECONDS),
    compare: z.enum(VOICE_COMPARE_SLOTS).optional(),
    listenFor: ListenForSchema.optional(),
    /** A voice exercise (docs/decisions/0261): the learner records takes on the
     * device and checks one, and that take gets the exercise's only AI
     * analysis. Never stored as `false`: absent is an ordinary task. Not a
     * course slot, so a course may hold any number, and never with `compare`.
     * The database reads it from the published document (114). */
    singleCheck: z.literal(true).optional(),
  })
  .superRefine((block, ctx) => {
    if (block.singleCheck && block.compare !== undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["singleCheck"],
        message: "An exercise with one check can't also be a before, interim or after recording.",
      });
    }
  });

/** True for a voice exercise with one AI check (docs/decisions/0261). */
export function isSingleCheckVoiceTask(block: Pick<VoiceTaskBlock, "singleCheck">): boolean {
  return block.singleCheck === true;
}

/** The most characters a written answer may hold (docs/decisions/0225
 * Decision 9: about 650 words, below the feedback's 5,000). The learner's
 * textarea and, from WRITE-002, a CHECK in the database enforce it. */
export const WRITING_ANSWER_MAX_CHARS = 4000;

/** A writing task (WRITE-001, docs/decisions/0225 Decision 5): a prompt and a
 * free text answer, never scored. `sendToTeacher` is required with no default,
 * so the author's choice is frozen into the data. */
export const WritingTaskBlockSchema = z.strictObject({
  id: z.string().min(1),
  kind: z.literal("task"),
  type: z.literal("writing"),
  prompt: InlineContentSchema,
  sendToTeacher: z.boolean(),
});

export const TaskBlockSchema = z.discriminatedUnion("type", [VoiceTaskBlockSchema, WritingTaskBlockSchema]);

export type VoiceTaskBlock = z.infer<typeof VoiceTaskBlockSchema>;
export type WritingTaskBlock = z.infer<typeof WritingTaskBlockSchema>;
export type TaskBlock = z.infer<typeof TaskBlockSchema>;

const DURATION_UNITS = { en: { min: "min", s: "s" }, ru: { min: "мин", s: "с" } } as const;

/** "3 min", "45 s", "2 min 30 s" — a voice task's limit as the learner and
 * the plain-text export read it. In English unless `lang` is "ru" ("3 мин",
 * "2 мин 30 с"): the lesson page passes the saved choice (docs/decisions/0364);
 * Studio and the export keep English. */
export function formatVoiceDuration(seconds: number, lang: "en" | "ru" = "en"): string {
  const u = DURATION_UNITS[lang];
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes === 0) return `${rest} ${u.s}`;
  return rest === 0 ? `${minutes} ${u.min}` : `${minutes} ${u.min} ${rest} ${u.s}`;
}
