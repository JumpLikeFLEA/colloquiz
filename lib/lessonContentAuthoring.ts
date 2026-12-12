import { createClient } from "@/lib/supabase/server";
import { beforeListenFor, type OtherPublishedLesson } from "@/lib/lessons";

// Read side of the lesson content editor (AUTH-002), opened to delegated
// editors by AUTH-007 (docs/decisions/0041). Same page-level-gate pattern as
// lib/courseAuthoring.ts: "lesson_versions: editor read" (migration 041)
// scopes every version read to can_edit_course, so the page component's
// canEditCourse(courseId) check (lib/courseAccess.ts) is what's load-bearing
// here, not RLS alone.

export type LessonContentDraft = {
  lessonId: string;
  lessonTitle: string;
  courseId: string;
  /** The latest lesson_versions row's document — the current draft — or an
   * empty array for a lesson with no saved content yet. */
  document: unknown[];
  /** The latest version's id, sent back as `baseVersionId` on save so
   * `save_lesson_version` can detect a concurrent edit. Null when the lesson
   * has no versions yet (a brand-new lesson). */
  baseVersionId: string | null;
  /** `lessons.published_version_id` — AUTH-005: compared against
   * `baseVersionId` to show whether the lesson has unpublished changes.
   * Null when the lesson has never been published. */
  publishedVersionId: string | null;
};

export async function getLessonContentDraft(lessonId: string): Promise<LessonContentDraft | null> {
  const supabase = await createClient();

  const { data: lesson, error: lessonErr } = await supabase
    .from("lessons")
    .select("id, title, course_id, published_version_id")
    .eq("id", lessonId)
    .maybeSingle();
  if (lessonErr) throw new Error(lessonErr.message);
  if (!lesson) return null;

  const { data: latest, error: versionErr } = await supabase
    .from("lesson_versions")
    .select("id, document")
    .eq("lesson_id", lessonId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (versionErr) throw new Error(versionErr.message);

  return {
    lessonId: lesson.id,
    lessonTitle: lesson.title,
    courseId: lesson.course_id,
    document: (latest?.document as unknown[] | undefined) ?? [],
    baseVersionId: latest?.id ?? null,
    publishedVersionId: lesson.published_version_id,
  };
}

export type LessonVersionSummary = {
  id: string;
  createdAt: string;
  source: "import" | "editor";
  authorDisplayName: string | null;
  authorFullName: string | null;
};

export async function listLessonVersions(lessonId: string): Promise<LessonVersionSummary[]> {
  const supabase = await createClient();

  // The FK hint is required: lesson_listens (migration 126) holds FKs to both
  // lesson_versions and profiles inside its primary key, so PostgREST also
  // sees a many-to-many path between them and refuses a bare `profiles(...)`
  // with PGRST201, which took the Studio lesson editor down (2026-12-12,
  // docs/decisions/0311 "Consequence"; e2e/studioLessonEditor.spec.ts).
  const { data, error } = await supabase
    .from("lesson_versions")
    .select("id, created_at, source, profiles!lesson_versions_created_by_fkey(display_name, full_name)")
    .eq("lesson_id", lessonId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);

  return (data ?? []).map((v) => {
    const profileRow = v.profiles as
      | { display_name: string | null; full_name: string | null }
      | { display_name: string | null; full_name: string | null }[]
      | null;
    const profile = Array.isArray(profileRow) ? (profileRow[0] ?? null) : profileRow;
    return {
      id: v.id,
      createdAt: v.created_at,
      source: v.source as "import" | "editor",
      authorDisplayName: profile?.display_name ?? null,
      authorFullName: profile?.full_name ?? null,
    };
  });
}

export async function getLessonVersionDocument(lessonId: string, versionId: string): Promise<unknown[] | null> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("lesson_versions")
    .select("document")
    .eq("lesson_id", lessonId)
    .eq("id", versionId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;

  return data.document as unknown[];
}

// The publishing lesson's course is read from the lesson row, never from the
// URL, so a mismatched `[id]` segment cannot point the check at another
// course. Archived lessons are included: unarchiving one must not bring back
// a second "before". Read under the caller's session; the editor read
// policy on lesson_versions (041) covers every version of a course they edit.
export async function otherPublishedLessons(
  supabase: Awaited<ReturnType<typeof createClient>>,
  lessonId: string,
): Promise<OtherPublishedLesson[]> {
  const { data: lesson, error: lessonErr } = await supabase
    .from("lessons")
    .select("course_id")
    .eq("id", lessonId)
    .maybeSingle();
  if (lessonErr) throw new Error(lessonErr.message);
  if (!lesson) return [];

  const { data: lessons, error: lessonsErr } = await supabase
    .from("lessons")
    .select("id, title, ordinal, published_version_id")
    .eq("course_id", lesson.course_id)
    .neq("id", lessonId)
    .not("published_version_id", "is", null);
  if (lessonsErr) throw new Error(lessonsErr.message);
  if (!lessons || lessons.length === 0) return [];

  const versionIds = lessons.map((l) => l.published_version_id as string);
  const { data: versions, error: versionsErr } = await supabase
    .from("lesson_versions")
    .select("id, document")
    .in("id", versionIds);
  if (versionsErr) throw new Error(versionsErr.message);
  const documentByVersion = new Map((versions ?? []).map((v) => [v.id as string, v.document as unknown]));

  // Fail closed: a published version this session cannot read would
  // otherwise count as "no voice task" and let a second "before" through.
  return lessons.map((l) => {
    const document = documentByVersion.get(l.published_version_id as string);
    if (document === undefined) {
      throw new Error(`publish: could not read published version of lesson ${l.id} for the voice-task check`);
    }
    return { lessonId: l.id as string, title: l.title as string, document, ordinal: l.ordinal as number };
  });
}

/** AUTH-020: the expressions on the course's "before" voice task, for a new
 * "after" task to start from (docs/decisions/0156 Decision 8). Read from the
 * course's other lessons' PUBLISHED versions, the same source as the publish
 * check, so a "before" nobody has published yet is not found. An editor read
 * that fails gives [] rather than breaking the editor page: the copy is a
 * convenience, not a gate. */
export async function getCourseBeforeListenFor(lessonId: string): Promise<string[]> {
  try {
    const others = await otherPublishedLessons(await createClient(), lessonId);
    return beforeListenFor(others.map((o) => o.document)) ?? [];
  } catch (e) {
    console.error(e);
    return [];
  }
}
