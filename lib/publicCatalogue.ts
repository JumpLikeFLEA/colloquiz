import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { CefrLevel } from "@/lib/courseLevels";
import type { CatalogueCourse } from "@/lib/courseCatalogue";
import { coursePrice, summariseLessons, type CatalogueLessonRow } from "@/lib/catalogueSummary";
import type { CatalogueTopic } from "@/lib/catalogueFilter";
import { nextCatalogueCourse } from "@/lib/courseCompletion";

/**
 * SHELL-010 — the public catalogue read, one row per published course.
 * Split out from lib/courseCatalogue.ts (which stays client-safe: the
 * authoring editor imports COURSE_SUBTITLE_MAX_LENGTH from there into a
 * Client Component) because this pulls in @/lib/supabase/server, which
 * fails the build the moment a Client Component imports anything from the
 * same module ("You're importing a module that depends on 'next/headers'"
 * — confirmed by a real `next build` failure, not assumed).
 *
 * Unlike lib/coursePage.ts's getPublicCourse (a single row fetched by a slug
 * the caller already chose deliberately), this is a LISTING, so it filters
 * `status = 'published'` explicitly rather than leaning on RLS alone: 035's
 * "courses: editor read" policy also grants a signed-in editor SELECT on
 * their own draft courses, which is fine for a slug they typed on purpose
 * but would leak that editor's drafts into their own view of the public
 * catalogue if this query relied only on RLS. The published-read policy
 * (028) still applies underneath — this filter is belt-and-braces, not a
 * second source of truth for what's public.
 *
 * Listed courses only (TCH-010, 088, docs/decisions/0171): a teacher's published
 * course opens by its URL (getPublicCourse reads by slug and does not filter on
 * `listed`) but is not in the catalogue until an admin lists it. The landing
 * hero's CTA course is the first of this list.
 *
 * Ordered by created_at: courses has no ordinal column (only lessons do),
 * and at one-course-today (docs/handoff.md, "Launch bar") the order is
 * moot — created_at is the least-surprising default for when a second and
 * third course arrive.
 *
 * Each course embeds its lessons' `estimated_minutes` plus the two columns
 * the size line needs to exclude drafts and archived lessons
 * (docs/decisions/0078). That exclusion happens in summariseLessons, not
 * here and not by RLS alone — "lessons: editor read" (041) hands a
 * signed-in editor every lesson of their course, so this listing would
 * otherwise count their drafts. One query, no N+1: PostgREST resolves the
 * embed through lessons.course_id.
 */
export const getPublishedCourses = cache(async (): Promise<CatalogueCourse[]> => {
  const supabase = await createClient();

  // 0277: the same query also embeds each course's signature phrases (migration 117).
  // SHELL-041 (docs/decisions/0275): the same one query now also embeds each lesson's
  // access_level (for the price) and the course's topic links; the active topics are
  // read once by getCatalogueTopics, so a link to a retired topic is dropped here.
  const [{ data, error }, topics] = await Promise.all([
    supabase
      .from("courses")
      .select(
        "slug, title, subtitle, cover_image_url, level, lessons(estimated_minutes, published_version_id, archived_at, access_level), course_topics(topic_code), course_phrases(position, text_en, chip_label)",
      )
      .eq("status", "published")
      .eq("listed", true)
      .order("created_at", { ascending: true }),
    getCatalogueTopics(),
  ]);
  if (error) throw new Error(error.message);
  const active = new Set(topics.map((t) => t.code));

  return (data ?? []).map((c) => {
    const lessons = (c.lessons ?? []) as CatalogueLessonRow[];
    const { lessonCount, totalMinutes } = summariseLessons(lessons);
    return {
      slug: c.slug,
      title: c.title,
      subtitle: c.subtitle,
      coverImageUrl: c.cover_image_url,
      level: c.level as CefrLevel,
      lessonCount,
      totalMinutes,
      price: coursePrice(lessons),
      topics: ((c.course_topics ?? []) as { topic_code: string }[]).map((t) => t.topic_code).filter((t) => active.has(t)),
      phrases: ((c.course_phrases ?? []) as { position: number; text_en: string; chip_label: string | null }[])
        .map((p) => ({ position: p.position, text: p.text_en, chipLabel: p.chip_label }))
        .sort((a, b) => a.position - b.position),
    };
  });
});

/**
 * SHELL-041: the active topics, in position order, with both labels. Read once per request
 * (`cache`); the table is public to read (116). A failed read gives no topics rather than
 * failing the landing: the catalogue then shows without a Topic group or topic lines.
 */
export const getCatalogueTopics = cache(async (): Promise<CatalogueTopic[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("topics")
    .select("code, label_en, label_ru, position")
    .is("archived_at", null)
    .order("position");
  if (error) {
    console.error("failed to read the catalogue topics", error.message);
    return [];
  }
  return (data ?? []).map((t) => ({
    code: t.code as string,
    labelEn: t.label_en as string,
    labelRu: t.label_ru as string,
    position: t.position as number,
  }));
});

/** PROG-008 (docs/decisions/0209): the listed course to offer once
 * `courseSlug` is finished (`nextCatalogueCourse`). A failed read offers none
 * rather than failing the page that asked. */
export async function getNextCatalogueCourse(courseSlug: string): Promise<{ slug: string; title: string } | null> {
  try {
    const next = nextCatalogueCourse(await getPublishedCourses(), courseSlug);
    return next && { slug: next.slug, title: next.title };
  } catch (err) {
    console.error("failed to read the catalogue for the next course", err);
    return null;
  }
}
