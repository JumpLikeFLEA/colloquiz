/**
 * docs/decisions/0306 — find lessons that show formatting as text ({A}fault{/A}) and,
 * with --apply, append a corrected DRAFT version of each. Dry run by default.
 *
 * It corrects the lesson's LATEST version in the database, not the authored/ file, so
 * Studio edits made since the import survive (a re-import with --adopt would lose them).
 * The new version keeps the latest one's `source`: an edited lesson stays protected from
 * a later import (import-lesson.ts, "EDITOR-SAVE PROTECTION").
 *
 * NEVER PUBLISHES. A learner sees the correction once the lesson is published in Studio.
 * A lesson whose draft already differed from its published version is marked DRAFT DIFFERS:
 * publishing it also releases those earlier edits.
 *
 * Markers in titles, descriptions and signature phrases are reported, never changed.
 *
 * Usage:
 *   npx tsx --env-file=<env> scripts/fix-literal-markers.ts [--course=<slug>] [--show] [--apply]
 *
 * --show prints each marked text. NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY
 * must be set. --apply on the hosted project is the owner's call (CLAUDE.md, "Stop and ask").
 */

import { createClient } from "@supabase/supabase-js";
import { parseLessonDocument } from "../lib/lessons";
import { LiteralMarkerError, convertLiteralMarkers, findLiteralMarkers } from "../lib/lessons/literalMarkers";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const apply = process.argv.includes("--apply");
const show = process.argv.includes("--show");
const onlyCourse = process.argv.find((a) => a.startsWith("--course="))?.slice("--course=".length);

function die(msg: string): never {
  console.error(msg);
  process.exit(1);
}
const unknown = process.argv.slice(2).filter((a) => !["--apply", "--show"].includes(a) && !a.startsWith("--course="));
if (unknown.length > 0) die(`Unknown argument(s): ${unknown.join(" ")}`);
if (!url || !key) die("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in env");

const supabase = createClient(url, key);
const PAGE = 500;

/** Every row of a query, page by page: PostgREST cuts a plain select at its row limit. */
async function all<T>(label: string, page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) die(`${label}: ${error.message}`);
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

/** JSONB does not keep key order, so documents are compared with keys sorted. */
function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, v) =>
    v !== null && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)))
      : v,
  );
}

type Course = { id: string; slug: string; status: string; title: string; subtitle: string | null; description: string | null };
type Lesson = { id: string; course_id: string; slug: string; ordinal: number; title: string; description: string | null; published_version_id: string | null; archived_at: string | null };
type Version = { id: string; document: unknown; source: string };

async function latestVersion(lessonId: string): Promise<Version | null> {
  const { data, error } = await supabase
    .from("lesson_versions")
    .select("id, document, source")
    .eq("lesson_id", lessonId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) die(`latest version of ${lessonId}: ${error.message}`);
  return data as Version | null;
}

async function run(): Promise<void> {
  console.log(`${apply ? "APPLY" : "Dry run"} against ${new URL(url!).origin}`);
  const courses = (
    await all<Course>("courses", (from, to) =>
      supabase.from("courses").select("id, slug, status, title, subtitle, description").order("slug").order("id").range(from, to),
    )
  ).filter((c) => !onlyCourse || c.slug === onlyCourse);
  if (courses.length === 0) die("No course matched: nothing was checked.");
  const lessons = await all<Lesson>("lessons", (from, to) =>
    supabase
      .from("lessons")
      .select("id, course_id, slug, ordinal, title, description, published_version_id, archived_at")
      .order("course_id")
      .order("ordinal")
      .order("id")
      .range(from, to),
  );
  const phrases = await all<{ course_id: string; text_en: string; chip_label: string }>("course_phrases", (from, to) =>
    supabase.from("course_phrases").select("course_id, text_en, chip_label").order("course_id").order("position").range(from, to),
  );

  const total = { lessons: 0, versions: 0, live: 0, draft: 0, strings: 0, differs: 0, written: 0, refused: 0, elsewhere: 0 };

  for (const course of courses) {
    const lines: string[] = [];
    const { id: _id, slug: _slug, status: _status, ...courseText } = course;
    for (const m of findLiteralMarkers({ ...courseText, phrases: phrases.filter((p) => p.course_id === course.id) })) {
      total.elsewhere++;
      lines.push(`  REPORT ONLY course ${m.path}: ${m.text.slice(0, 100)}`);
    }

    for (const lesson of lessons.filter((l) => l.course_id === course.id)) {
      total.lessons++;
      const name = `${lesson.ordinal}. ${lesson.slug}`;
      for (const m of findLiteralMarkers({ title: lesson.title, description: lesson.description })) {
        total.elsewhere++;
        lines.push(`  REPORT ONLY ${name} ${m.path}: ${m.text.slice(0, 100)}`);
      }

      const latest = await latestVersion(lesson.id);
      if (!latest) continue;
      total.versions++;
      let published: Version | null = latest.id === lesson.published_version_id ? latest : null;
      if (!published && lesson.published_version_id) {
        const { data, error } = await supabase.from("lesson_versions").select("id, document, source").eq("id", lesson.published_version_id).single();
        if (error) die(`published version of ${name}: ${error.message}`);
        published = data as Version;
        total.versions++;
      }

      const inLive = published ? findLiteralMarkers(published.document).length : 0;
      const inDraft = findLiteralMarkers(latest.document);
      if (inLive === 0 && inDraft.length === 0) continue;
      if (inLive > 0) total.live++;

      const differs = published !== null && canonicalJson(published.document) !== canonicalJson(latest.document);
      const notes = [
        ...(lesson.archived_at ? ["ARCHIVED"] : []),
        published ? `live: ${inLive}` : "not published",
        `draft: ${inDraft.length} (${latest.source})`,
        // After a fix the draft always differs; say so only when it holds something else too.
        ...(differs && (inDraft.length > 0 || canonicalJson(convertSafely(published!.document)) !== canonicalJson(latest.document)) ? ["DRAFT DIFFERS"] : []),
        ...(inDraft.length === 0 ? ["draft already fixed, needs publishing"] : []),
      ];
      if (notes.includes("DRAFT DIFFERS")) total.differs++;

      if (inDraft.length > 0) {
        total.draft++;
        total.strings += inDraft.length;
        let fixed: unknown;
        try {
          fixed = convertLiteralMarkers(latest.document);
        } catch (e) {
          if (!(e instanceof LiteralMarkerError)) throw e;
          total.refused++;
          lines.push(`  ${name}: REFUSED, ${e.message}`);
          continue;
        }
        const parsed = parseLessonDocument(fixed);
        // A draft can be invalid for its own reasons (an unfinished exercise). Not ours to fix or hide.
        if (!parsed.ok) notes.push(`note: the draft has ${parsed.errors.length} other validation issue(s)`);
        if (apply) {
          // Someone may have saved in Studio since the read above: never write over that.
          const now = await latestVersion(lesson.id);
          if (now?.id !== latest.id) {
            total.refused++;
            lines.push(`  ${name}: REFUSED, a newer version was saved during this run; run again`);
            continue;
          }
          const { error } = await supabase.from("lesson_versions").insert({ lesson_id: lesson.id, document: fixed, source: latest.source });
          if (error) die(`version insert failed for ${course.slug} / ${name}: ${error.message}`);
          total.written++;
          notes.push("new draft version written");
        }
      }
      lines.push(`  ${name}: ${notes.join(", ")}`);
      if (show) for (const m of inDraft) lines.push(`      [${m.path}] ${m.text.replace(/\n/g, " / ").slice(0, 140)}`);
    }
    if (lines.length > 0) console.log(`\n${course.slug} (${course.status})\n${lines.join("\n")}`);
  }

  console.log(
    `\nChecked ${courses.length} course(s), ${total.lessons} lesson(s), ${total.versions} version(s). ` +
      `Markers: ${total.live} lesson(s) live, ${total.draft} latest version(s) (${total.strings} texts), ${total.elsewhere} title/description/phrase(s). ` +
      `Draft differs from published: ${total.differs}. Refused: ${total.refused}. ` +
      (apply ? `New draft versions written: ${total.written}. Nothing was published.` : "Nothing was written."),
  );
  if (total.refused > 0) process.exitCode = 1;
}

/** The published document as the fix would leave it; itself when it can't be converted. */
function convertSafely(document: unknown): unknown {
  try {
    return convertLiteralMarkers(document);
  } catch {
    return document;
  }
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
