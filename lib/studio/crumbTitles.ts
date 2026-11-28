import { cache } from "react";
import { isUuid } from "@/lib/ids";
import { createClient } from "@/lib/supabase/server";
import type { CrumbTitles } from "./crumbs";

/**
 * The course and lesson titles the Studio trail names (docs/decisions/0259
 * Decision 3), read under the caller's own RLS: a course they cannot read
 * comes back as no title, and the trail says "Course". A failed read never
 * throws: the trail is chrome, and the page under it has its own errors.
 */
export const crumbTitles = cache(async (segments: string[]): Promise<CrumbTitles> => {
  const [section, courseId, sub, lessonId] = segments;
  if (section !== "courses" || !isUuid(courseId)) return {};
  const wantLesson = sub === "lessons" && isUuid(lessonId);
  try {
    const supabase = await createClient();
    const [course, lesson] = await Promise.all([
      supabase.from("courses").select("title").eq("id", courseId).maybeSingle(),
      wantLesson
        ? supabase.from("lessons").select("title").eq("id", lessonId).eq("course_id", courseId).maybeSingle()
        : Promise.resolve(null),
    ]);
    return {
      course: (course.data as { title: string } | null)?.title ?? null,
      lesson: (lesson?.data as { title: string } | null | undefined)?.title ?? null,
    };
  } catch (e) {
    console.error("Studio trail: title read failed", e);
    return {};
  }
});
