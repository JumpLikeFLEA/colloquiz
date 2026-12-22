import * as z from "../zod";

/**
 * A course's signature phrases (docs/decisions/0277, 0279; migrations 117, 118): short
 * English lines a learner can say after the course, each with a chip (the short form on
 * the landing's phrase button and the dino game's pickup). The landing's talking-dino
 * block and the dino game read them.
 *
 * Nobody types them in Studio any more (0279): they are written as part of the course
 * import, by the session that imports a course file (`phrases` in
 * `authored/courses/<slug>.json`, scripts/import-lesson.ts) and by the in-app import's
 * plan step. `replace_course_phrases` (118, service role only) is the one write and the
 * authority; the schema here mirrors it so a course file fails offline, before any write.
 */

export const MIN_COURSE_PHRASES = 4;
export const MAX_COURSE_PHRASES = 5;
export const PHRASE_MAX_LENGTH = 80;
export const CHIP_LABEL_MAX_LENGTH = 24;

/** One stored phrase, as the catalogue read returns it. */
export type CoursePhrase = {
  position: number;
  text: string;
  chipLabel: string | null;
};

const oneLine = (max: number, what: string) =>
  z
    .string()
    .transform((s) => s.trim())
    .refine((s) => s.length > 0, { message: `${what} is empty` })
    .refine((s) => s.length <= max, { message: `${what} is longer than ${max} characters` })
    .refine((s) => !/[\r\n]/.test(s), { message: `${what} has a line break` });

export const CoursePhraseFileSchema = z.strictObject({
  text: oneLine(PHRASE_MAX_LENGTH, "phrase"),
  chip: oneLine(CHIP_LABEL_MAX_LENGTH, "chip"),
});

/** A course's phrases in a course file or an import plan: 4–5, in order, no text twice. */
export const CoursePhrasesFileSchema = z
  .array(CoursePhraseFileSchema)
  .min(MIN_COURSE_PHRASES, { message: `a course has ${MIN_COURSE_PHRASES} to ${MAX_COURSE_PHRASES} phrases` })
  .max(MAX_COURSE_PHRASES, { message: `a course has ${MIN_COURSE_PHRASES} to ${MAX_COURSE_PHRASES} phrases` })
  .superRefine((phrases, ctx) => {
    const seen = new Set<string>();
    phrases.forEach((p, index) => {
      const key = p.text.toLowerCase();
      if (seen.has(key)) ctx.addIssue({ code: "custom", path: [index, "text"], message: `duplicate phrase "${p.text}"` });
      seen.add(key);
    });
  });

export type CoursePhraseFile = z.infer<typeof CoursePhraseFileSchema>;

/** What a refusal from `replace_course_phrases` (118) means. */
export const REPLACE_PHRASES_ERRORS: Record<string, string> = {
  course_not_found: "the course does not exist",
  invalid_shape: "a phrase is not {text, chip}",
  too_few: `fewer than ${MIN_COURSE_PHRASES} phrases`,
  too_many: `more than ${MAX_COURSE_PHRASES} phrases`,
  empty: "a phrase is empty",
  too_long: `a phrase is longer than ${PHRASE_MAX_LENGTH} characters or has a line break`,
  chip_empty: "a chip is empty",
  chip_too_long: `a chip is longer than ${CHIP_LABEL_MAX_LENGTH} characters or has a line break`,
  duplicate: "the same phrase twice",
};

export function replacePhrasesErrorMessage(result: { error?: string; position?: number } | null): string {
  const what = (result?.error && REPLACE_PHRASES_ERRORS[result.error]) || result?.error || "unknown refusal";
  return result?.position ? `${what} (phrase ${result.position})` : what;
}
