/**
 * docs/decisions/0279 — print a course's lessons as plain text, READ-ONLY, so the session
 * that writes the course's signature phrases (the import-course skill, its backfill step)
 * reads what learners actually see, not an `authored/` file that Studio edits may have
 * moved past.
 *
 * Per non-archived lesson, in ordinal order: its published version, else its latest
 * version (a draft course's lessons may have none published yet). Text only, through
 * lib/coursePhrases/sourceText.ts; ids, marks and explanations are dropped.
 *
 * Usage:
 *   npx tsx --env-file=.env.local scripts/course-text.ts <course-slug>
 *   npx tsx --env-file=.env.local scripts/course-text.ts --list
 *
 * --list prints every course: slug, status, listed, level, and how many phrases it has.
 * NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY must be set (it reads drafts too).
 * It writes nothing.
 */

import { createClient } from "@supabase/supabase-js";
import { courseSourceText, type SourceLesson } from "../lib/coursePhrases/sourceText";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const slug = process.argv.slice(2).find((a) => !a.startsWith("--"));
const list = process.argv.includes("--list");

function die(msg: string): never {
  console.error(msg);
  process.exit(1);
}

if (!url || !key) die("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in env");
if (!slug && !list) die("Usage: course-text.ts <course-slug> | --list");

const supabase = createClient(url, key);

async function listCourses(): Promise<void> {
  const { data, error } = await supabase
    .from("courses")
    .select("slug, status, listed, level, course_phrases(position)")
    .order("created_at", { ascending: true });
  if (error) die(`courses read failed: ${error.message}`);
  console.log(`Supabase: ${url}`);
  for (const c of data ?? []) {
    const phrases = (c.course_phrases as unknown[] | null)?.length ?? 0;
    console.log(`${c.slug}\t${c.status}\t${c.listed ? "listed" : "unlisted"}\t${c.level}\t${phrases} phrases`);
  }
}

async function printCourse(courseSlug: string): Promise<void> {
  const { data: course, error } = await supabase
    .from("courses")
    .select("id, title, lessons(id, ordinal, title, archived_at, published_version_id)")
    .eq("slug", courseSlug)
    .maybeSingle();
  if (error) die(`course read failed: ${error.message}`);
  if (!course) die(`course "${courseSlug}" does not exist`);

  const lessons = ((course.lessons ?? []) as {
    id: string;
    ordinal: number;
    title: string;
    archived_at: string | null;
    published_version_id: string | null;
  }[]).filter((l) => l.archived_at === null);

  const source: SourceLesson[] = [];
  for (const lesson of lessons) {
    const query = supabase.from("lesson_versions").select("document").eq("lesson_id", lesson.id);
    const { data: version, error: vErr } = lesson.published_version_id
      ? await query.eq("id", lesson.published_version_id).maybeSingle()
      : await query.order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (vErr) die(`version read failed for "${lesson.title}": ${vErr.message}`);
    source.push({ ordinal: lesson.ordinal, title: lesson.title, document: version?.document ?? [] });
  }

  console.log(courseSourceText(course.title as string, source));
}

(list ? listCourses() : printCourse(slug!)).catch((e) => {
  console.error(e);
  process.exit(1);
});
