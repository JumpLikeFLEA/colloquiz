import { createClient } from "@/lib/supabase/server";
import { createAnonClient } from "@/lib/supabase/anon";
import { readPublicCourse } from "@/lib/coursePage";
import { getNextCatalogueCourse } from "@/lib/publicCatalogue";
import { getLessonVersionDocument } from "@/lib/lessonContentAuthoring";
import { countPracticeBlocks, parseLessonDocument } from "@/lib/lessons";
import { isAudioBlock } from "@/lib/lessonPlayer/steps";
import { previewNav, type PreviewNav } from "@/lib/lessonPreviewNav";
import { whatsNextPath } from "@/lib/whatsNext/entry";

/**
 * docs/decisions/0276 — what the author's preview on the learner's surface
 * draws for one lesson version.
 *
 * The lesson row and its course are read under the author's own session
 * ("lessons: editor read", 041), so a draft lesson or a draft course still
 * has a title, a description and a band. The version's document is read the
 * same way, and RLS returns it only to someone who edits the course. The
 * course around the lesson is read as a session-less visitor
 * (`readPublicCourse` with the anon client, the visitor view's precedent,
 * AUTH-009), so the rail's lessons and their states are a visitor's.
 */
export type LessonPreviewHead = {
  lessonId: string;
  lessonSlug: string;
  title: string;
  description: string | null;
  estimatedMinutes: number | null;
  ordinal: number;
  publishedVersionId: string | null;
  courseId: string;
  courseSlug: string;
  courseTitle: string;
};

/** The lesson and its course under the caller's session, or null when the caller can't read it. */
export async function getLessonPreviewHead(lessonId: string): Promise<LessonPreviewHead | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lessons")
    .select("id, slug, title, description, estimated_minutes, ordinal, published_version_id, course_id, courses!inner(slug, title)")
    .eq("id", lessonId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const courseRel = data.courses as { slug: string; title: string } | { slug: string; title: string }[];
  const course = Array.isArray(courseRel) ? courseRel[0] : courseRel;
  return {
    lessonId: data.id,
    lessonSlug: data.slug,
    title: data.title,
    description: data.description,
    estimatedMinutes: data.estimated_minutes,
    ordinal: data.ordinal,
    publishedVersionId: data.published_version_id,
    courseId: data.course_id,
    courseSlug: course.slug,
    courseTitle: course.title,
  };
}

export type LessonPreviewBody = PreviewNav & {
  document: unknown[];
  /** Exercises in the PREVIEWED document, not the published version's count. */
  itemCount: number;
};

/**
 * The version's document and where it sits in the course. Null when the
 * version does not exist for this lesson or the caller can't read it. Call
 * only after the caller has passed `canEditCourse`.
 */
export async function getLessonPreviewBody(head: LessonPreviewHead, versionId: string): Promise<LessonPreviewBody | null> {
  const [document, course, nextCourse] = await Promise.all([
    getLessonVersionDocument(head.lessonId, versionId),
    // A failed visitor read must not take the preview down: no course context, as for a draft course.
    readPublicCourse(createAnonClient(), head.courseSlug).catch((err: unknown) => {
      console.error("lesson preview: failed to read the course as a visitor", err);
      return { state: "not_found" as const };
    }),
    getNextCatalogueCourse(head.courseSlug),
  ]);
  if (document === null) return null;

  const parsed = parseLessonDocument(document);
  const itemCount = parsed.ok ? countPracticeBlocks(parsed.document) : 0;
  const audioCount = parsed.ok ? parsed.document.filter(isAudioBlock).length : 0;
  const nav = previewNav(
    course.state === "ok"
      ? {
          title: course.title,
          lessons: course.lessons,
          versionIds: course.versionIds,
        }
      : null,
    { slug: head.lessonSlug, title: head.title, ordinal: head.ordinal, itemCount, audioCount },
    nextCourse,
  );
  // PROG-028: the author sees the learner's "What's next?" on a course the spec lists.
  const whatsNextHref = whatsNextPath(head.courseSlug);
  return { ...nav, course: nav.course && { ...nav.course, whatsNextHref }, document, itemCount };
}
