/**
 * VOC-006 (docs/decisions/0340) — the notebook's Vocabulary part, read from `my_vocabulary()`
 * (migration 136, 0332 section 2): one page of the learner's words, newest first, keyset paged on
 * `(created_at, id)`, with `total` under the filter and, on the first page only, `courses` (the
 * chips, each with its count). SQL decides every row; this only reads the JSON.
 *
 * Strict like parseNotebook: an answer that is not a page is null (the page fails, never shows an
 * empty list), and a word that does not read is dropped and reported.
 */

export type VocabOrigin = "lesson_text" | "typed" | "fix" | "import";
export type TranslationSource = "author" | "ai" | "learner";

export type VocabWord = {
  id: string;
  phrase: string;
  translation: string | null;
  translationSource: TranslationSource | null;
  note: string | null;
  /** The lesson sentence or the fix's Better line it came from; null for a typed or imported word. */
  context: string | null;
  origin: VocabOrigin;
  courseId: string | null;
  courseTitle: string | null;
  lessonId: string | null;
  lessonTitle: string | null;
  /** 136's stored `fits_rule`: false only for an imported own note over 5 words or 40 characters. */
  fitsRule: boolean;
  /** VOC-013 (migration 143): a short English meaning and a second example sentence, or null. */
  meaning: string | null;
  example: string | null;
  /** 136's Study box, 0–5: 0 is still learning, 1 and up is known (0331 ruling 10, VOC-008). */
  box: number;
  /** VOC-004 (144): the clip's storage key, or null; vocabClipUrl builds its URL. */
  audioKey: string | null;
  createdAt: string;
};

export type VocabCursor = { createdAt: string; id: string };
export type VocabCourse = { courseId: string; title: string | null; count: number };

export type VocabularyPage = {
  words: VocabWord[];
  next: VocabCursor | null;
  total: number;
  /** Present on a first page (no cursor) only. */
  courses: VocabCourse[] | null;
};

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Raw) : null);
const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const filled = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);
const time = (v: unknown): string | null => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : null);
const count = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null);

const ORIGINS: readonly VocabOrigin[] = ["lesson_text", "typed", "fix", "import"];
const SOURCES: readonly TranslationSource[] = ["author", "ai", "learner"];

function toWord(raw: unknown): VocabWord | null {
  const r = obj(raw);
  const id = str(r?.id);
  const phrase = str(r?.phrase);
  const createdAt = time(r?.created_at);
  const origin = ORIGINS.find((o) => o === r?.origin);
  const box = r?.box;
  if (!r || !id || phrase === null || !createdAt || !origin || typeof r.fits_rule !== "boolean") return null;
  if (typeof box !== "number" || !Number.isInteger(box) || box < 0 || box > 5) return null;
  const translation = filled(r.translation);
  return {
    id,
    phrase,
    translation,
    translationSource: translation === null ? null : (SOURCES.find((s) => s === r.translation_source) ?? null),
    note: filled(r.note),
    context: filled(r.context),
    origin,
    courseId: str(r.course_id),
    courseTitle: str(r.course_title),
    lessonId: str(r.lesson_id),
    lessonTitle: str(r.lesson_title),
    fitsRule: r.fits_rule,
    meaning: filled(r.meaning),
    example: filled(r.example),
    box,
    audioKey: filled(r.audio_key),
    createdAt,
  };
}

function toCursor(raw: unknown): VocabCursor | null {
  const r = obj(raw);
  const createdAt = time(r?.created_at);
  const id = str(r?.id);
  return createdAt && id ? { createdAt, id } : null;
}

function toCourse(raw: unknown): VocabCourse | null {
  const r = obj(raw);
  const courseId = str(r?.course_id);
  const n = count(r?.count);
  return courseId && n !== null ? { courseId, title: str(r?.title), count: n } : null;
}

export function parseVocabularyPage(raw: unknown, onInvalid: (row: unknown) => void = () => {}): VocabularyPage | null {
  const r = obj(raw);
  const total = count(r?.total);
  if (!r || !Array.isArray(r.words) || total === null) return null;
  if (r.next !== null && r.next !== undefined && toCursor(r.next) === null) return null;
  if (r.courses !== undefined && !Array.isArray(r.courses)) return null;
  const words = r.words.flatMap((w) => {
    const word = toWord(w);
    if (word === null) onInvalid(w);
    return word === null ? [] : [word];
  });
  const courses = Array.isArray(r.courses)
    ? r.courses.flatMap((c) => {
        const course = toCourse(c);
        if (course === null) onInvalid(c);
        return course === null ? [] : [course];
      })
    : null;
  return { words, next: r.next ? toCursor(r.next) : null, total, courses };
}

/**
 * What the row says about the translation:
 * - `ready`: there is one;
 * - `pending`: none yet, and the request path or the nightly sweep will try (VOC-003);
 * - `none`: none, and nothing will fetch one until the learner edits the word: an imported own
 *   note (0332 4.2, policy 1.19) or a phrase with Cyrillic in it (0335: never sent), the
 *   conditions `vocab_pending_translations` (138) skips;
 * - `outside`: the word is over the rule, so it is never translated (0332 4.2).
 * The learner can type one in every state but `outside` (VIS-009: an always-open field).
 */
export type TranslationState = "ready" | "pending" | "none" | "outside";

const CYRILLIC = /[Ѐ-ӿ]/;

export function translationState(w: Pick<VocabWord, "translation" | "fitsRule" | "origin" | "phrase">): TranslationState {
  if (w.translation !== null) return "ready";
  if (!w.fitsRule) return "outside";
  if (w.origin === "import" || CYRILLIC.test(w.phrase)) return "none";
  return "pending";
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SEP = "_";

/** The cursor as `?before=`: the timestamp exactly as SQL returned it (microseconds kept), then the id. */
export function cursorParam(c: VocabCursor): string {
  return `${c.createdAt}${SEP}${c.id}`;
}

/** `?before=`, allow-listed: anything that is not a timestamp and a uuid is the first page (null). */
export function parseCursor(raw: unknown): VocabCursor | null {
  if (typeof raw !== "string") return null;
  const at = raw.lastIndexOf(SEP);
  if (at <= 0) return null;
  const createdAt = raw.slice(0, at);
  const id = raw.slice(at + 1);
  return UUID.test(id) && !Number.isNaN(Date.parse(createdAt)) ? { createdAt, id } : null;
}

/** A course id fit to send as `p_course`: a uuid, or nothing (SQL would refuse anything else). */
export function courseParam(raw: unknown): string | null {
  return typeof raw === "string" && UUID.test(raw) ? raw : null;
}
