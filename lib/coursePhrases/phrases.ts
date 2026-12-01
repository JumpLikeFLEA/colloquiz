import { z } from "zod";
import { UUID_RE } from "../ids";

/**
 * A course's signature phrases (docs/decisions/0277, migration 117): short English
 * lines a learner can say after the course. The landing's talking-dino block and the
 * dino game read them. The rules here mirror `set_course_phrases` so Studio can show
 * a field's error before the round trip; the SQL is the authority.
 */

export const MAX_COURSE_PHRASES = 5;
export const PHRASE_MAX_LENGTH = 80;
export const CHIP_LABEL_MAX_LENGTH = 24;

/** One stored phrase, as the catalogue read returns it. */
export type CoursePhrase = {
  position: number;
  text: string;
  chipLabel: string | null;
};

/** What Studio sends: the list in order, labels blank or absent when unused. */
export const CoursePhrasesInputSchema = z.object({
  courseId: z.string().regex(UUID_RE),
  phrases: z
    .array(z.object({ text: z.string(), label: z.string().nullable().optional() }))
    .max(MAX_COURSE_PHRASES),
});

export type PhraseDraft = { text: string; label: string };

export type PhraseError = "empty" | "too_long" | "label_too_long" | "duplicate";

/**
 * The first problem with each draft row, or null, by the SQL's rules: text trimmed
 * 1–80 characters on one line, label trimmed at most 24, no phrase twice (case and
 * outer spaces aside; the later row is the one marked).
 */
export function phraseErrors(drafts: readonly PhraseDraft[]): (PhraseError | null)[] {
  const seen = new Set<string>();
  return drafts.map((d) => {
    const text = d.text.trim();
    const label = d.label.trim();
    if (text === "") return "empty";
    if (text.length > PHRASE_MAX_LENGTH || /[\r\n]/.test(text)) return "too_long";
    if (label.length > CHIP_LABEL_MAX_LENGTH || /[\r\n]/.test(label)) return "label_too_long";
    const key = text.toLowerCase();
    if (seen.has(key)) return "duplicate";
    seen.add(key);
    return null;
  });
}

/** The body for `set_course_phrases`: trimmed, a blank label as null. */
export function toPhrasePayload(drafts: readonly PhraseDraft[]): { text: string; label: string | null }[] {
  return drafts.map((d) => ({ text: d.text.trim(), label: d.label.trim() || null }));
}

/** What a refusal from `set_course_phrases` says to the author. */
export const COURSE_PHRASE_ERRORS: Record<string, string> = {
  forbidden: "You can't change this course's phrases. If your author seat has ended, Studio is read-only.",
  course_not_found: "That course no longer exists. Reload the page.",
  invalid_shape: "The phrases could not be read. Reload the page and try again.",
  too_many: `A course has at most ${MAX_COURSE_PHRASES} phrases.`,
  empty: "A phrase is empty. Write it, or remove the row.",
  too_long: `A phrase is longer than ${PHRASE_MAX_LENGTH} characters or has a line break.`,
  label_too_long: `A chip label is longer than ${CHIP_LABEL_MAX_LENGTH} characters.`,
  duplicate: "The same phrase is in the list twice.",
};

export function coursePhraseErrorMessage(code: string | undefined): string {
  return (code && COURSE_PHRASE_ERRORS[code]) || "Could not save the phrases.";
}
