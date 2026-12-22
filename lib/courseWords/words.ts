import * as z from "../zod";
import { phraseKey } from "../notebook/phraseKey";
import { trimNote } from "../notebook/noteForm";
import { VOCAB_EXAMPLE_MAX, VOCAB_MEANING_MAX } from "../vocabulary/extras";
import { phraseError, vocabPhrase, VOCAB_NOTE_MAX, VOCAB_TRANSLATION_MAX, type VocabPhraseError } from "../vocabulary/phrase";

/**
 * CNT-022 (docs/decisions/0331 input 5, 0332 section 1): a course's word list, `words` in a
 * course file, written to `course_words` by `replace_course_words` (migration 137, service role
 * only). SQL decides; this mirrors every rule so a course file fails offline, before any write.
 * The cases both sides assert are the "course word cases" block in
 * supabase/verify/137_course_words.sql and, for the optional meaning and example (VOC-013,
 * migration 143: the limits only, an author may inflect the phrase in her own example), the
 * "course word extras cases" block in supabase/verify/143_vocab_meaning_example.sql.
 *
 * A phrase goes through `vocabPhrase` first, the same normalisation a learner's highlighted
 * phrase gets, so a list entry and a learner's word meet on one `phrase_key`.
 */

export type CourseWordError =
  | "invalid_shape"
  | VocabPhraseError
  | "translation_empty"
  | "translation_too_long"
  | "note_too_long"
  | "meaning_too_long"
  | "example_too_long";

export type CourseWord = { phrase: string; translation: string; note?: string; meaning?: string; example?: string };

const KEYS = new Set(["phrase", "translation", "note", "meaning", "example"]);
const OPTIONAL = ["note", "meaning", "example"] as const;
const chars = (s: string) => [...s].length;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** The error `replace_course_words` gives this one element, or null. Same order as the SQL. */
export function courseWordError(raw: unknown): CourseWordError | null {
  if (!isRecord(raw)) return "invalid_shape";
  if (typeof raw.phrase !== "string" || typeof raw.translation !== "string") return "invalid_shape";
  if (OPTIONAL.some((k) => raw[k] !== undefined && raw[k] !== null && typeof raw[k] !== "string")) return "invalid_shape";
  if (Object.keys(raw).some((k) => !KEYS.has(k))) return "invalid_shape";
  const pe = phraseError(vocabPhrase(raw.phrase));
  if (pe) return pe;
  const translation = trimNote(raw.translation);
  if (translation === "") return "translation_empty";
  if (chars(translation) > VOCAB_TRANSLATION_MAX) return "translation_too_long";
  if (typeof raw.note === "string" && chars(trimNote(raw.note)) > VOCAB_NOTE_MAX) return "note_too_long";
  if (typeof raw.meaning === "string" && chars(trimNote(raw.meaning)) > VOCAB_MEANING_MAX) return "meaning_too_long";
  if (typeof raw.example === "string" && chars(trimNote(raw.example)) > VOCAB_EXAMPLE_MAX) return "example_too_long";
  return null;
}

/** An element that passed `courseWordError`, as it is sent: normalised and trimmed. */
export function normaliseCourseWord(raw: {
  phrase: string;
  translation: string;
  note?: string | null;
  meaning?: string | null;
  example?: string | null;
}): CourseWord {
  const opt = (v: string | null | undefined) => (typeof v === "string" ? trimNote(v) : "");
  const note = opt(raw.note);
  const meaning = opt(raw.meaning);
  const example = opt(raw.example);
  return {
    phrase: trimNote(vocabPhrase(raw.phrase)),
    translation: trimNote(raw.translation),
    ...(note ? { note } : {}),
    ...(meaning ? { meaning } : {}),
    ...(example ? { example } : {}),
  };
}

export type CourseWordsListError = { error: CourseWordError | "duplicate" | "not_an_array"; position?: number };

/** The first refusal for a whole list, 1-based like the SQL's `position`, or null. */
export function courseWordsListError(list: unknown): CourseWordsListError | null {
  if (!Array.isArray(list)) return { error: "not_an_array" };
  const seen = new Set<string>();
  for (let i = 0; i < list.length; i++) {
    const error = courseWordError(list[i]);
    if (error) return { error, position: i + 1 };
    const key = phraseKey(normaliseCourseWord(list[i] as CourseWord).phrase);
    if (seen.has(key)) return { error: "duplicate", position: i + 1 };
    seen.add(key);
  }
  return null;
}

/** What a refusal means, for the importer's output and the schema's message. */
export const COURSE_WORD_ERRORS: Record<CourseWordsListError["error"] | "course_not_found", string> = {
  course_not_found: "the course does not exist",
  not_an_array: "`words` is not a list",
  invalid_shape: "a word is not { phrase, translation, note?, meaning?, example? }",
  empty: "a phrase has no word in it",
  too_long: "a phrase is longer than 40 characters",
  too_many_words: "a phrase has more than 5 words",
  translation_empty: "a translation is empty",
  translation_too_long: `a translation is longer than ${VOCAB_TRANSLATION_MAX} characters`,
  note_too_long: `a note is longer than ${VOCAB_NOTE_MAX} characters`,
  meaning_too_long: `a meaning is longer than ${VOCAB_MEANING_MAX} characters`,
  example_too_long: `an example is longer than ${VOCAB_EXAMPLE_MAX} characters`,
  duplicate: "the same phrase twice (compared as the learner's word is: case and apostrophes aside)",
};

export function courseWordsErrorMessage(result: { error?: string; position?: number } | null): string {
  const what = (result?.error && COURSE_WORD_ERRORS[result.error as keyof typeof COURSE_WORD_ERRORS]) || result?.error || "unknown refusal";
  return result?.position ? `${what} (word ${result.position})` : what;
}

/** A course file's `words`: checked as `replace_course_words` checks, then normalised. */
export const CourseWordsFileSchema = z
  .array(z.unknown())
  .superRefine((list, ctx) => {
    const bad = courseWordsListError(list);
    if (bad) {
      const index = (bad.position ?? 1) - 1;
      const phrase = (list[index] as { phrase?: unknown } | undefined)?.phrase;
      ctx.addIssue({
        code: "custom",
        path: [index],
        message: `${COURSE_WORD_ERRORS[bad.error]}${typeof phrase === "string" ? ` ("${phrase}")` : ""}`,
      });
    }
  })
  .transform((list) => list.map((w) => normaliseCourseWord(w as CourseWord)));

/** `replace_course_words`'s answer when it is ok. */
export type CourseWordsResult = {
  ok: true;
  dry_run: boolean;
  prune: boolean;
  added: number;
  updated: number;
  unchanged: number;
  skipped_edited: number;
  /** Words deleted in Studio (139): never brought back by a course file. */
  skipped_deleted?: number;
  missing_from_file: number;
  removed: number;
  total: number;
};

/** One line per count, for the importer. */
export function formatCourseWordsResult(r: CourseWordsResult): string[] {
  const would = r.dry_run ? "would be " : "";
  return [
    `  added: ${r.added}`,
    `  updated: ${r.updated}`,
    `  unchanged: ${r.unchanged}`,
    `  skipped (edited in Studio): ${r.skipped_edited}`,
    `  skipped (deleted in Studio): ${r.skipped_deleted ?? 0}`,
    `  missing from the file: ${r.missing_from_file}${r.prune ? "" : " (kept; --prune removes the ones never edited in Studio)"}`,
    `  ${would}removed: ${r.removed}`,
    `  total in the course${r.dry_run ? " now" : ""}: ${r.total}`,
  ];
}
