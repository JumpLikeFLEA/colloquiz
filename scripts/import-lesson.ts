/**
 * Import an authored lesson course file into draft `lesson_versions` rows —
 * never publishing (CNT-004). Mirrors the retired scripts/import-course.ts's
 * shape (validate-then-write, --dry-run, --adopt) for the Alliengll lesson
 * model (docs/decisions/0018 Decision 2, 0022, 0023).
 *
 * One file holds one course plus every one of its lessons:
 *
 *   authored/courses/future-imperfect.json
 *
 *   {
 *     "slug": "future-imperfect",
 *     "title": "Future Imperfect",
 *     "level": "B1",
 *     "status": "draft",
 *     "lessons": [
 *       { "slug": "section-a", "title": "Section A", "document": [ ...blocks ] },
 *       ...
 *     ]
 *   }
 *
 * MATCH KEYS (docs/decisions/0023 — there is no `authored_key` column on
 * `courses` or `lessons`, unlike the retired course schema's `questions`):
 *   - a course matches an existing row on `courses.slug`.
 *   - a lesson matches an existing row on `(course_id, lessons.slug)`
 *     (migration 043). Both are natural, importer-agnostic keys; a lesson's
 *     slug is immutable once created (0023).
 *
 * VALIDATION ORDER (acceptance: "validates with CNT-003 before any write.
 * An invalid file writes nothing"):
 *   1. zod validates the file's own shape (course/lesson metadata fields).
 *   2. Every lesson's `document` is validated with `parseLessonDocument`
 *      (lib/lessons — CNT-003 + the CNT-007 self_check/table/mark_a/mark_b
 *      extensions), the SAME function the future authoring-route save path
 *      will call, so an imported document and an editor-saved one are held
 *      to one contract.
 *   3. Lesson slugs are checked for uniqueness within the file.
 * All three run fully before anything touches the database; every failure
 * across every lesson is collected and printed together.
 *
 * EDITOR-SAVE PROTECTION (0018 "carried forward": "the `updated_by` /
 * `--adopt` protection against an import overwriting in-app edits" —
 * reinterpreted for `lesson_versions`' append-only, source-tagged design,
 * since there is no `updated_by` column here to check). For a lesson that
 * already exists, if its LATEST version has `source = 'editor'`, this
 * importer refuses to append a new `source = 'import'` version over it
 * unless `--adopt` is passed — an in-app edit is not something the JSON in
 * `authored/` should silently reclaim. Lesson METADATA (title, description,
 * estimated_minutes) has no such marker and no in-app editor yet
 * (AUTH-001), so it is always upserted from the file.
 *
 * IDEMPOTENT CONTENT (beyond key-matching): if a lesson's incoming document
 * is structurally identical to its latest version's, no new version row is
 * appended — `lesson_versions` is append-only, so re-running this importer
 * against an unchanged file must not grow the version history on every
 * invocation.
 *
 * NEVER PUBLISHES: only `lessons.published_version_id` (set by
 * `publish_lesson`, a human/editor action) makes a version live. This
 * script only ever inserts new draft `lesson_versions` rows.
 *
 * Free sample is NEVER set here — see docs/decisions/0023 Decision 2. A
 * freshly imported lesson keeps `access_level`'s column default
 * (`entitled`, migration 055) until an editor sets it via
 * `set_lesson_access_level` (AUTH-009).
 *
 * Usage:
 *   npx tsx --env-file=.env.local scripts/import-lesson.ts <file> [--dry-run] [--adopt]
 *
 * --dry-run reads the current database state (to compute what WOULD change)
 *   but writes nothing.
 * --adopt overwrites a lesson whose latest version has source='editor'.
 * --phrases-only (docs/decisions/0279) writes ONLY the course's signature phrases, to a
 *   course that already exists by slug: no course metadata, no lesson, no version. The
 *   file is a `{ "slug", "phrases" }` file or a whole course file. It is the backfill
 *   path for a course already imported or built in Studio, and it cannot clobber an
 *   in-app edit to a lesson.
 * --words-only (CNT-022) writes ONLY the course's word list, to a course that already exists
 *   by slug, the --phrases-only pattern. The file is a `{ "slug", "words" }` file or a whole
 *   course file.
 * --prune (with `words`) also removes the list's words that are missing from the file and were
 *   never edited in Studio. Without it nothing is ever removed.
 *
 * WORDS (CNT-022, docs/decisions/0332 section 1): a course file's optional `words` ({ phrase,
 * translation, note? }, possibly thousands) are MERGED into `course_words` through
 * `replace_course_words` (137, service role only), in one call: new phrases are added, a word
 * never edited in Studio is updated, a word edited in Studio is skipped, a word missing from the
 * file is kept (unless --prune). --dry-run asks the same function for its counts without writing.
 * Absent `words` leaves the list untouched.
 *
 * PHRASES (docs/decisions/0279): a course file's optional `phrases` (4–5 { text, chip })
 * replace the course's signature phrases through `replace_course_phrases` (118, service
 * role only) after the course is written. Absent leaves them untouched.
 * --env-file=.env.local is required (tsx does not load .env automatically);
 * NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY must be set (the
 * service-role key bypasses RLS — this script runs with no user session, so
 * the authenticated-editor RPCs (`create_lesson`, `save_lesson_version`) are
 * not usable here; it writes to `courses`/`lessons`/`lesson_versions`
 * directly, the same way the retired `import-course.ts` wrote to
 * `courses`/`course_stages`/`questions` directly).
 */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";
import {
  CourseFileSchema,
  CoursePhrasesOnlyFileSchema,
  CourseWordsOnlyFileSchema,
  type CourseFile,
  type LessonFile,
} from "../lib/lessons/courseFile";
import { replacePhrasesErrorMessage, type CoursePhraseFile } from "../lib/coursePhrases/phrases";
import {
  courseWordsErrorMessage,
  formatCourseWordsResult,
  type CourseWord,
  type CourseWordsResult,
} from "../lib/courseWords/words";
import { parseLessonDocument } from "../lib/lessons";
import { findLiteralMarkers } from "../lib/lessons/literalMarkers";
import { matchingPresentationWarning } from "../lib/items/matching";
import {
  applyImportTopics,
  importTopicsMessage,
  unusableTopicCodes,
} from "../lib/topics/courseTopics";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

// ── CLI ─────────────────────────────────────────────────────
const filePath = process.argv.slice(2).find((a) => !a.startsWith("--"));
const dryRun = process.argv.includes("--dry-run");
// --adopt: overwrite a lesson whose latest version was saved by the editor
// (source='editor'). Without it, such a lesson is SKIPPED with a printed
// reason — the file in authored/ should not silently clobber an in-app fix.
const adopt = process.argv.includes("--adopt");
const phrasesOnly = process.argv.includes("--phrases-only");
const wordsOnly = process.argv.includes("--words-only");
const prune = process.argv.includes("--prune");

function die(msg: string): never {
  console.error(msg);
  process.exit(1);
}

if (!filePath) {
  die("Usage: import-lesson.ts <file> [--dry-run] [--adopt] [--phrases-only | --words-only] [--prune]");
}
if (phrasesOnly && wordsOnly) die("--phrases-only and --words-only are exclusive");
if (prune && phrasesOnly) die("--prune applies to a word list, not to --phrases-only");
if (!url || !key) {
  die("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in env");
}

// ── Load + validate (file shape, then every lesson's document) ──────────
function readJson(path: string): unknown {
  const raw = readFileSync(path, "utf-8");
  try {
    return JSON.parse(raw);
  } catch (e) {
    die(`${path}: invalid JSON — ${(e as Error).message}`);
  }
}

function loadCourseFile(path: string): CourseFile {
  const parsed = readJson(path);
  const result = CourseFileSchema.safeParse(parsed);
  if (!result.success) {
    console.error(`Validation failed in ${path}:`);
    for (const issue of result.error.issues) {
      console.error(`  [${issue.path.join(".")}] ${issue.message}`);
    }
    process.exit(1);
  }
  return result.data;
}

// `JSONB` does not preserve key order (Postgres may reorder or canonicalize
// object keys on write), so a plain `JSON.stringify` comparison between a
// freshly-parsed document and one round-tripped through the database would
// report a false "changed" on every unchanged re-import — sorting keys
// recursively before stringifying makes the comparison order-independent for
// objects while still order-sensitive for arrays (block/run order matters).
function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, val) => {
    if (val !== null && typeof val === "object" && !Array.isArray(val)) {
      return Object.fromEntries(Object.entries(val).sort(([a], [b]) => a.localeCompare(b)));
    }
    return val;
  });
}

// Validates every lesson's document with the same parser the editor's save
// path uses (CNT-003). What gets WRITTEN to `lesson_versions.document` is
// the raw `lesson.document` from the file, never `result.document` — the
// parsed form nests a practice block's item under `item: {...}`
// (serializeLessonDocument's docstring explains why), which is not the
// shape `parseLessonDocument` reads back on a future preview/publish.
function validateDocuments(course: CourseFile): void {
  // Formatting written as text ({A}…{/A}) would be shown to the learner (docs/decisions/0306).
  const errors: string[] = findLiteralMarkers(course).map((m) => `[${m.path}]: formatting written as text: ${m.text.slice(0, 120)}`);

  for (const lesson of course.lessons) {
    const result = parseLessonDocument(lesson.document);
    if (!result.ok) {
      for (const err of result.errors) {
        errors.push(`lesson "${lesson.slug}" [${err.field}]: ${err.message}`);
      }
    }
  }

  if (errors.length > 0) {
    console.error(`Lesson document validation failed (${errors.length} issue(s)):`);
    for (const e of errors) console.error(`  ${e}`);
    process.exit(1);
  }
}

// Refinement 2 (docs/decisions/0060): advisory only — never fails the run,
// never touched by --dry-run's write gate. Walks the RAW (unparsed) document
// blocks, since the warning needs to tell "presentation absent" apart from
// "presentation explicitly \"pairs\"", a distinction `parseLessonDocument`'s
// parsed output has already erased via zod's default.
function printMatchingPresentationWarnings(course: CourseFile): void {
  for (const lesson of course.lessons) {
    for (const raw of lesson.document) {
      if (typeof raw !== "object" || raw === null) continue;
      const block = raw as { kind?: unknown; type?: unknown; payload?: unknown; id?: unknown };
      if (block.kind !== "practice" || block.type !== "matching") continue;
      const warning = matchingPresentationWarning(block.payload);
      if (warning) {
        console.warn(`warning: lesson "${lesson.slug}" matching item "${String(block.id)}": ${warning}`);
      }
    }
  }
}

// ── Signature phrases (docs/decisions/0279) ───────────────────────────────
function printPhrases(phrases: readonly CoursePhraseFile[]): void {
  console.log(`Signature phrases (${phrases.length}):`);
  phrases.forEach((p, i) => console.log(`  ${i + 1}. ${p.text}  [chip: ${p.chip}]`));
}

async function writePhrases(
  supabase: SupabaseClient,
  courseId: string,
  phrases: readonly CoursePhraseFile[],
): Promise<void> {
  const { data, error } = await supabase.rpc("replace_course_phrases", { p_course_id: courseId, p_phrases: [...phrases] });
  if (error) die(`phrases: ${error.message}`);
  const result = data as { ok?: boolean; error?: string; position?: number; count?: number } | null;
  if (!result?.ok) die(`phrases: refused, ${replacePhrasesErrorMessage(result)}`);
  console.log(`Phrases applied: ${result.count}.`);
}

/** --phrases-only: the phrases of a course that already exists, nothing else. */
async function runPhrasesOnly(): Promise<void> {
  const parsed = CoursePhrasesOnlyFileSchema.safeParse(readJson(filePath!));
  if (!parsed.success) {
    console.error(`Validation failed in ${filePath}:`);
    for (const issue of parsed.error.issues) console.error(`  [${issue.path.join(".")}] ${issue.message}`);
    process.exit(1);
  }
  const { slug, phrases } = parsed.data;
  const supabase = createClient(url!, key!);
  const { data: course, error } = await supabase.from("courses").select("id, title").eq("slug", slug).maybeSingle();
  if (error) die(`course read failed: ${error.message}`);
  if (!course) die(`course "${slug}" does not exist: --phrases-only never creates a course`);

  console.log(`Course "${slug}" (${course.title as string}): phrases only.`);
  printPhrases(phrases);
  if (dryRun) {
    console.log("Dry run — nothing written.");
    return;
  }
  await writePhrases(supabase, course.id as string, phrases);
}

// ── Word list (CNT-022) ───────────────────────────────────────────────────
/**
 * One `replace_course_words` call for the whole list; with --dry-run, the same call with
 * p_dry_run, which counts and writes nothing. Prints the counts and the elapsed time.
 */
async function writeWords(
  supabase: SupabaseClient,
  courseId: string,
  words: readonly CourseWord[],
): Promise<void> {
  console.log(`Word list: ${words.length} word(s) in the file${prune ? ", --prune" : ""}${dryRun ? ", dry run" : ""}.`);
  const started = performance.now();
  const { data, error } = await supabase.rpc("replace_course_words", {
    p_course_id: courseId,
    p_words: [...words],
    p_prune: prune,
    p_dry_run: dryRun,
  });
  const elapsed = ((performance.now() - started) / 1000).toFixed(2);
  if (error) die(`words: ${error.message} (after ${elapsed} s)`);
  const result = data as (CourseWordsResult | { ok: false; error?: string; position?: number }) | null;
  if (!result?.ok) die(`words: refused, ${courseWordsErrorMessage(result)}`);
  for (const line of formatCourseWordsResult(result)) console.log(line);
  console.log(`  replace_course_words: one call, ${elapsed} s`);
}

/** --words-only: the word list of a course that already exists, nothing else. */
async function runWordsOnly(): Promise<void> {
  const parsed = CourseWordsOnlyFileSchema.safeParse(readJson(filePath!));
  if (!parsed.success) {
    console.error(`Validation failed in ${filePath}:`);
    for (const issue of parsed.error.issues) console.error(`  [${issue.path.join(".")}] ${issue.message}`);
    process.exit(1);
  }
  const { slug, words } = parsed.data;
  const supabase = createClient(url!, key!);
  const { data: course, error } = await supabase.from("courses").select("id, title").eq("slug", slug).maybeSingle();
  if (error) die(`course read failed: ${error.message}`);
  if (!course) die(`course "${slug}" does not exist: --words-only never creates a course`);

  console.log(`Course "${slug}" (${course.title as string}): word list only.`);
  await writeWords(supabase, course.id as string, words);
  if (dryRun) console.log("Dry run — nothing written.");
}

// ── Plan: what each lesson would do, computed against current DB state ──
type LessonPlan =
  | { slug: string; action: "create"; lesson: LessonFile }
  | { slug: string; action: "update-metadata-and-append"; lesson: LessonFile; lessonId: string }
  | { slug: string; action: "update-metadata-only-unchanged-content"; lesson: LessonFile; lessonId: string }
  | { slug: string; action: "skip-editor-protected"; lesson: LessonFile; lessonId: string; reason: string };

async function run() {
  const course = loadCourseFile(filePath!);
  validateDocuments(course);
  printMatchingPresentationWarnings(course);

  const supabase = createClient(url!, key!);

  // AUTH-028: before anything is written, check the file's topic codes against the
  // database (read-only), so a bad code fails the run with nothing half-imported.
  // The write step below re-checks inside _apply_course_topics.
  const listActiveCodes = async (): Promise<string[]> => {
    const { data, error } = await supabase.from("topics").select("code").is("archived_at", null);
    if (error) die(`topics read failed: ${error.message}`);
    return (data ?? []).map((r) => r.code as string);
  };
  if (course.topics !== undefined) {
    const { data: topicRows, error: topicsErr } = await supabase.from("topics").select("code, archived_at");
    if (topicsErr) die(`topics read failed: ${topicsErr.message}`);
    const rows = (topicRows ?? []).map((r) => ({ code: r.code as string, archivedAt: (r.archived_at as string | null) ?? null }));
    const problem = unusableTopicCodes(course.topics, rows);
    if (problem.unknown.length || problem.retired.length) {
      die(`topics: ${importTopicsMessage(problem, rows.filter((r) => r.archivedAt === null).map((r) => r.code))}`);
    }
  }

  // 1. Resolve (not write) the course row, to compute the plan against real state.
  const { data: existingCourse, error: courseReadErr } = await supabase
    .from("courses")
    .select("id")
    .eq("slug", course.slug)
    .maybeSingle();
  if (courseReadErr) die(`course read failed: ${courseReadErr.message}`);

  const courseIsNew = !existingCourse;
  let courseId = existingCourse?.id as string | undefined;

  // 2. Resolve each lesson's existing row + latest version, to build the plan.
  const plans: LessonPlan[] = [];
  if (courseId) {
    const { data: existingLessons, error: lessonsErr } = await supabase
      .from("lessons")
      .select("id, slug")
      .eq("course_id", courseId);
    if (lessonsErr) die(`lesson read failed: ${lessonsErr.message}`);

    const lessonIdBySlug = new Map((existingLessons ?? []).map((l) => [l.slug as string, l.id as string]));

    for (const lesson of course.lessons) {
      const lessonId = lessonIdBySlug.get(lesson.slug);
      if (!lessonId) {
        plans.push({ slug: lesson.slug, action: "create", lesson });
        continue;
      }

      const { data: latestVersion, error: versionErr } = await supabase
        .from("lesson_versions")
        .select("source, document")
        .eq("lesson_id", lessonId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (versionErr) die(`version read failed for lesson "${lesson.slug}": ${versionErr.message}`);

      if (latestVersion?.source === "editor" && !adopt) {
        plans.push({
          slug: lesson.slug,
          action: "skip-editor-protected",
          lesson,
          lessonId,
          reason: `latest version was saved by the editor (source='editor'); use --adopt to overwrite`,
        });
        continue;
      }

      const unchanged =
        latestVersion != null && canonicalJson(latestVersion.document) === canonicalJson(lesson.document);
      plans.push({
        slug: lesson.slug,
        action: unchanged ? "update-metadata-only-unchanged-content" : "update-metadata-and-append",
        lesson,
        lessonId,
      });
    }
  } else {
    for (const lesson of course.lessons) {
      plans.push({ slug: lesson.slug, action: "create", lesson });
    }
  }

  const created = plans.filter((p) => p.action === "create").length;
  const appendedForExisting = plans.filter((p) => p.action === "update-metadata-and-append").length;
  // A new lesson also gets its first version written on create — counted
  // separately from "created" above only for the write loop's own logic,
  // but a printed "draft versions written" figure must include it, or the
  // summary would misreport a brand-new lesson as having no content at all.
  const versionsWritten = created + appendedForExisting;
  const unchanged = plans.filter((p) => p.action === "update-metadata-only-unchanged-content").length;
  const skipped = plans.filter(
    (p): p is Extract<LessonPlan, { action: "skip-editor-protected" }> => p.action === "skip-editor-protected",
  );

  console.log(
    `Course "${course.slug}" (${courseIsNew ? "new" : "existing"}): ${course.lessons.length} lesson(s) in file — ` +
      `${created} to create (each with its first draft version), ${appendedForExisting} existing lesson(s) to get a new draft version, ` +
      `${unchanged} unchanged, ${skipped.length} skipped.`,
  );
  if (skipped.length > 0) {
    console.log(`Skipped (use --adopt to overwrite):`);
    for (const p of skipped) console.log(`  ${p.slug}: ${p.reason}`);
  }
  if (course.phrases) printPhrases(course.phrases);
  else console.log("No signature phrases in the file: the course's phrases are left as they are.");
  if (!course.words) console.log("No word list in the file: the course's words are left as they are.");
  else if (courseIsNew) console.log(`Word list: ${course.words.length} word(s), all new.`);
  else if (dryRun) await writeWords(supabase, courseId!, course.words);

  if (dryRun) {
    console.log("Dry run — nothing written.");
    return;
  }

  // ── Write ───────────────────────────────────────────────────
  if (!courseId) {
    const { data: insertedCourse, error: insertCourseErr } = await supabase
      .from("courses")
      .insert({
        slug: course.slug,
        title: course.title,
        subtitle: course.subtitle ?? null,
        description: course.description ?? null,
        level: course.level,
        status: course.status,
      })
      .select("id")
      .single();
    if (insertCourseErr || !insertedCourse) die(`course insert failed: ${insertCourseErr?.message}`);
    courseId = insertedCourse.id as string;
  } else {
    const { error: updateCourseErr } = await supabase
      .from("courses")
      .update({
        title: course.title,
        subtitle: course.subtitle ?? null,
        description: course.description ?? null,
        level: course.level,
        status: course.status,
      })
      .eq("id", courseId);
    if (updateCourseErr) die(`course update failed: ${updateCourseErr.message}`);
  }

  // AUTH-028: absent `topics` leaves the course's links untouched.
  const topicsOutcome = await applyImportTopics(
    course.topics,
    async (codes) => {
      const { data, error } = await supabase.rpc("_apply_course_topics", { p_course_id: courseId, p_codes: codes });
      if (error) return { ok: false, error: error.message };
      return (data ?? {}) as { ok?: boolean; error?: string; code?: string };
    },
    listActiveCodes,
  );
  if (topicsOutcome.status === "failed") die(`topics: ${topicsOutcome.message}`);
  if (topicsOutcome.status === "applied") console.log(`Topics applied: ${topicsOutcome.count}.`);

  // docs/decisions/0279: absent `phrases` leaves the course's phrases untouched.
  if (course.phrases) await writePhrases(supabase, courseId!, course.phrases);
  // CNT-022: absent `words` leaves the course's list untouched.
  if (course.words) await writeWords(supabase, courseId!, course.words);

  for (const plan of plans) {
    const { lesson } = plan;
    let lessonId: string;

    if (plan.action === "create") {
      // ordinal: append after the current max, matching create_lesson's own
      // "next ordinal" logic (041) — this script bypasses that RPC (no user
      // session to run it as), so it re-derives the same rule directly.
      const { data: maxRow } = await supabase
        .from("lessons")
        .select("ordinal")
        .eq("course_id", courseId)
        .order("ordinal", { ascending: false })
        .limit(1)
        .maybeSingle();
      const nextOrdinal = (maxRow?.ordinal ?? 0) + 1;

      const { data: insertedLesson, error: insertLessonErr } = await supabase
        .from("lessons")
        .insert({
          course_id: courseId,
          slug: lesson.slug,
          ordinal: nextOrdinal,
          title: lesson.title,
          description: lesson.description ?? null,
          estimated_minutes: lesson.estimatedMinutes ?? null,
          // access_level / in_free_sample deliberately omitted — their
          // defaults ('entitled' / false, 055) apply; see
          // docs/decisions/0023 Decision 2.
        })
        .select("id")
        .single();
      if (insertLessonErr || !insertedLesson) {
        die(`lesson insert failed for "${lesson.slug}": ${insertLessonErr?.message}`);
      }
      lessonId = insertedLesson.id as string;
    } else {
      lessonId = plan.lessonId;
      const { error: updateLessonErr } = await supabase
        .from("lessons")
        .update({
          title: lesson.title,
          description: lesson.description ?? null,
          estimated_minutes: lesson.estimatedMinutes ?? null,
        })
        .eq("id", lessonId);
      if (updateLessonErr) die(`lesson metadata update failed for "${lesson.slug}": ${updateLessonErr.message}`);
    }

    if (plan.action === "create" || plan.action === "update-metadata-and-append") {
      const { error: versionErr } = await supabase.from("lesson_versions").insert({
        lesson_id: lessonId,
        document: lesson.document,
        source: "import",
      });
      if (versionErr) die(`version insert failed for "${lesson.slug}": ${versionErr.message}`);
    }
  }

  console.log(
    `Done. Course "${course.slug}" upserted; ${created} lesson(s) created, ${versionsWritten} draft version(s) written total, ` +
      `${unchanged} lesson(s) had unchanged content, ${skipped.length} lesson(s) skipped.`,
  );
}

(phrasesOnly ? runPhrasesOnly() : wordsOnly ? runWordsOnly() : run()).catch((e) => {
  console.error(e);
  process.exit(1);
});
