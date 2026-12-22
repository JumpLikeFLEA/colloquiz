import * as z from "../zod";
import { authoredString } from "../authoredString";
import { CEFR_LEVELS } from "../courseLevels";
import { LESSON_SLUG_RE } from "../lessonSlug";
import { CoursePhrasesFileSchema } from "../coursePhrases/phrases";
import { CourseWordsFileSchema } from "../courseWords/words";

/**
 * The authored-file shape for one course plus every one of its lessons
 * (CNT-004's `authored/courses/<slug>.json`). Shared by `import-lesson.ts`
 * (CNT-004, the importer) and `validate-course-file.ts` (the offline shape
 * check a course file must pass before being handed to the importer), so
 * the two validate against one schema instead of two that could drift.
 * `document` is validated structurally only (a bare array); the actual
 * block-shape / practice-item contract is CNT-003+CNT-007's job, enforced by
 * `parseLessonDocument` — never re-implemented here.
 *
 * Originally (CNT-005) also shared with a scripted LLM drafting step
 * (`scripts/draft-lesson.ts`) that produced files in this same shape. That
 * script was dropped — docs/decisions/0028 — in favour of drafting in a chat
 * session from `prompts/draft-lesson.md`; the file CONTRACT here is
 * unchanged, only that one producer is gone. Do not reintroduce a
 * "shared with the drafting step" rationale without re-reading 0028 first.
 */

// Reuses lib/lessonSlug.ts's LESSON_SLUG_RE (CNT-010) rather than its own
// copy, so the importer's format check and the create_lesson/update_lesson_slug
// RPCs' format check can't silently drift apart.
export const slugField = () =>
  z.string().regex(LESSON_SLUG_RE, "must be lowercase kebab-case (a-z, 0-9, single hyphens)");

export const LessonFileSchema = z.strictObject({
  slug: slugField(),
  title: authoredString(),
  description: authoredString(1, { allowNewlines: true }).optional(),
  estimatedMinutes: z.number().int().positive().optional(),
  document: z.array(z.unknown()),
});

export const CourseFileSchema = z
  .strictObject({
    slug: slugField(),
    title: authoredString(),
    subtitle: authoredString(1).optional(),
    description: authoredString(1, { allowNewlines: true }).optional(),
    level: z.enum(CEFR_LEVELS),
    // AUTH-028 (docs/decisions/0274): topic codes from Studio's Topics page. Shape only
    // here (offline); whether a code exists and is active is checked against the
    // database by the importer. Absent leaves the course's topics untouched.
    topics: z.array(slugField()).optional(),
    // docs/decisions/0279: the course's 4–5 signature phrases ({ text, chip }), written by
    // whoever imports the file (the import-course skill). The importer replaces the
    // course's phrases with these; absent leaves them untouched.
    phrases: CoursePhrasesFileSchema.optional(),
    // CNT-022 (docs/decisions/0332 section 1): the course's word list ({ phrase, translation,
    // note? }), possibly thousands long. The importer merges it into course_words; absent
    // leaves the list untouched.
    words: CourseWordsFileSchema.optional(),
    status: z.enum(["draft", "published"]).default("draft"),
    lessons: z.array(LessonFileSchema).min(1),
  })
  .superRefine((course, ctx) => {
    const seenTopics = new Set<string>();
    (course.topics ?? []).forEach((code, index) => {
      if (seenTopics.has(code)) {
        ctx.addIssue({ code: "custom", path: ["topics", index], message: `duplicate topic "${code}" within this file` });
      }
      seenTopics.add(code);
    });
    const seen = new Set<string>();
    course.lessons.forEach((lesson, index) => {
      if (seen.has(lesson.slug)) {
        ctx.addIssue({
          code: "custom",
          path: ["lessons", index, "slug"],
          message: `duplicate lesson slug "${lesson.slug}" within this file`,
        });
      }
      seen.add(lesson.slug);
    });
  });

export type CourseFile = z.infer<typeof CourseFileSchema>;
export type LessonFile = z.infer<typeof LessonFileSchema>;

/**
 * docs/decisions/0279: what `import-lesson.ts --phrases-only` reads, the backfill path for a
 * course that is already in the database. A small `{ slug, phrases }` file, or a whole course
 * file (its other keys are ignored here; the lessons are not validated or written).
 */
export const CoursePhrasesOnlyFileSchema = z.object({
  slug: slugField(),
  phrases: CoursePhrasesFileSchema,
});

/**
 * CNT-022: what `import-lesson.ts --words-only` reads, for a course already in the database. A
 * `{ "slug", "words" }` file or a whole course file (its other keys are ignored here).
 */
export const CourseWordsOnlyFileSchema = z.object({
  slug: slugField(),
  words: CourseWordsFileSchema,
});
