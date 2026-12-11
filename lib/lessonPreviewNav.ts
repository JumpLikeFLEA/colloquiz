import type { LessonCourseContext } from "./courseCompletion";
import { lessonNav, type LessonState } from "./coursePageProgress";
import type { NextLessonLink } from "./publicLesson";

/**
 * docs/decisions/0276 — where the author's preview of one lesson version sits
 * in its course, as a visitor would meet it. Pure, so it is tested without a
 * database; lib/lessonPreview.ts does the reads.
 *
 * `course` is the course as a session-less visitor reads it (published,
 * non-archived lessons with their SQL states, in the course page's
 * ordinal-then-slug order), or null when a visitor can't read the course at
 * all (a draft course). The previewed lesson may be missing from it (a draft
 * lesson, or an archived one): it is then placed where its ordinal puts it,
 * so "Lesson N of M" and the rail read as they will once it is published.
 * Its title, exercise and clip counts are always the previewed ones, never the
 * published version's.
 */
export type PreviewCourse = {
  title: string;
  lessons: readonly { slug: string; title: string; ordinal: number; itemCount: number; audioCount: number; state: LessonState }[];
  /** Published version id by lesson slug, as `PublicCourse.versionIds`. */
  versionIds: Readonly<Record<string, string>>;
};

export type PreviewLesson = { slug: string; title: string; ordinal: number; itemCount: number; audioCount: number };

export type PreviewNav = {
  position: { index: number; total: number } | null;
  nextLesson: NextLessonLink | null;
  course: LessonCourseContext | undefined;
};

export function previewNav(
  course: PreviewCourse | null,
  lesson: PreviewLesson,
  nextCourse: { slug: string; title: string } | null,
): PreviewNav {
  if (!course) return { position: null, nextLesson: null, course: undefined };

  const lessons = course.lessons.some((l) => l.slug === lesson.slug)
    ? course.lessons.map((l) => (l.slug === lesson.slug ? { ...l, title: lesson.title, itemCount: lesson.itemCount, audioCount: lesson.audioCount } : l))
    : spliceByOrder(course.lessons, { ...lesson, state: "open" as const });

  const nav = lessonNav(lessons, lesson.slug);
  return {
    position: nav && { index: nav.position, total: nav.total },
    nextLesson: nav?.next ? { slug: nav.next.slug, title: nav.next.title } : null,
    course: {
      title: course.title,
      lessonSlug: lesson.slug,
      lessons: lessons.map((l) => ({
        slug: l.slug,
        title: l.title,
        state: l.state,
        versionId: course.versionIds[l.slug] ?? null,
        itemCount: l.itemCount,
        audioCount: l.audioCount,
      })),
      attempts: null,
      nextCourse,
    },
  };
}

/** Inserts `lesson` before the first lesson that sorts after it by ordinal, then slug. */
function spliceByOrder<T extends { slug: string; ordinal: number }>(lessons: readonly T[], lesson: T): T[] {
  const at = lessons.findIndex((l) => l.ordinal > lesson.ordinal || (l.ordinal === lesson.ordinal && l.slug > lesson.slug));
  const index = at === -1 ? lessons.length : at;
  return [...lessons.slice(0, index), lesson, ...lessons.slice(index)];
}
