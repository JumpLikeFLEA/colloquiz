/**
 * The quiz result's read of the live catalogue (ONB-002, docs/onboarding-quiz.md
 * "The result"; docs/decisions/0257). Fills playable.ts's `LiveState` from the
 * database the caller's own session sees, so what is "open" is what
 * `course_lesson_states` (055) says, never a column read here.
 *
 * Reads, for any result:
 *  1. one `courses` query by slug (embedding each course's lessons), over
 *     every course the result might name: its routes' courses, p1's (the
 *     fallback start) and, when the songs showcase or note applies, the song
 *     courses. Published and listed only: "live" is both.
 *  2. one `course_lesson_states` call per START CANDIDATE: a live course with
 *     a published lesson, tried in route order until one has an open lesson.
 *     A course after the first playable one is never asked.
 *  3. only when no route course is playable anywhere (not even p1): the
 *     catalogue read, `readCatalogueStart`.
 *
 * The client is a parameter so a test can count the calls (the card asks for
 * the query count of a two-route result).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { firstOpenLessonLink, publishedLessonsOnly, type LessonStateRow } from "../coursePageProgress";
import type { CatalogueStart, LiveState } from "./playable";
import { PACKAGES } from "./routes";
import type { QuizResult } from "./resolve";

interface LessonRow {
  id: string;
  slug: string;
  title: string;
  ordinal: number;
  published_version_id: string | null;
  archived_at: string | null;
}

interface CourseRow {
  id: string;
  slug: string;
  title: string;
  level: string;
  lessons: LessonRow[] | null;
}

/** The course page's lesson order: ordinal, then slug (lib/coursePage.ts). */
function orderedPublished(lessons: readonly LessonRow[] | null): LessonRow[] {
  return publishedLessonsOnly(lessons ?? []).sort((a, b) => a.ordinal - b.ordinal || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
}

/** The first lesson open to the caller, or null; one RPC, skipped when no lesson is published. */
async function firstOpenSlug(supabase: SupabaseClient, course: CourseRow): Promise<string | null> {
  const lessons = orderedPublished(course.lessons);
  if (lessons.length === 0) return null;
  const { data, error } = await supabase.rpc("course_lesson_states", { p_course_id: course.id });
  if (error) throw new Error(error.message);
  return firstOpenLessonLink(lessons, (data ?? []) as LessonStateRow[])?.slug ?? null;
}

/** Slugs the result may need: every route's courses, p1's, and the songs when they show. */
export function wantedSlugs(result: QuizResult): string[] {
  const wanted = new Set<string>();
  for (const route of result.routes) for (const slug of route.order) wanted.add(slug);
  for (const c of PACKAGES.p1.courses) wanted.add(c.slug);
  if (result.songs || result.songsNoteCandidate) for (const c of PACKAGES.songs.courses) wanted.add(c.slug);
  return [...wanted];
}

export async function readQuizLiveState(
  supabase: SupabaseClient,
  result: QuizResult,
): Promise<{ live: LiveState; catalogue: CatalogueStart | null }> {
  const { data, error } = await supabase
    .from("courses")
    .select("id, slug, title, level, lessons(id, slug, title, ordinal, published_version_id, archived_at)")
    .in("slug", wantedSlugs(result))
    .eq("status", "published")
    .eq("listed", true);
  if (error) throw new Error(error.message);

  const courses = new Map(((data as CourseRow[] | null) ?? []).map((c) => [c.slug, c]));
  const live: Record<string, { live: boolean; title: string; level: string; firstOpenLessonSlug: string | null }> = {};
  for (const c of courses.values()) live[c.slug] = { live: true, title: c.title, level: c.level, firstOpenLessonSlug: null };

  // One state call per course, however many routes ask: memoised by slug.
  const asked = new Map<string, Promise<string | null>>();
  const open = (slug: string) => {
    const course = courses.get(slug);
    if (!course) return Promise.resolve(null);
    let p = asked.get(slug);
    if (!p) {
      p = firstOpenSlug(supabase, course);
      asked.set(slug, p);
    }
    return p;
  };

  /** Walks `slugs` in order and stops at the first course with an open lesson. */
  const firstPlayable = async (slugs: readonly string[]): Promise<boolean> => {
    for (const slug of slugs) {
      const found = await open(slug);
      if (found) {
        live[slug].firstOpenLessonSlug = found;
        return true;
      }
    }
    return false;
  };

  const routeResults = await Promise.all(result.routes.map((r) => firstPlayable(r.order)));
  let needsFallback = routeResults.some((ok) => !ok);
  let p1Playable = false;
  if (needsFallback) p1Playable = await firstPlayable(PACKAGES.p1.courses.map((c) => c.slug));
  needsFallback = needsFallback && !p1Playable;

  return { live, catalogue: needsFallback ? await readCatalogueStart(supabase) : null };
}

/** The first listed course, oldest first, with a lesson open to the caller: the last fallback. */
export async function readCatalogueStart(supabase: SupabaseClient): Promise<CatalogueStart | null> {
  const { data, error } = await supabase
    .from("courses")
    .select("id, slug, title, level, lessons(id, slug, title, ordinal, published_version_id, archived_at)")
    .eq("status", "published")
    .eq("listed", true)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  for (const course of (data ?? []) as CourseRow[]) {
    const lessonSlug = await firstOpenSlug(supabase, course);
    if (lessonSlug) return { courseSlug: course.slug, title: course.title, lessonSlug };
  }
  return null;
}
