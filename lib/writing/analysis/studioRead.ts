import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { contactLabels } from "@/lib/voice/analysis/studioRead";
import { VOICE_LIST_PAGE_SIZE, type VoiceListFilters } from "@/lib/voice/analysis/studioList";
import { writingTaskPrompt } from "./request";
import { parseStoredWritingCheck } from "./view";
import { toWritingCheckListRow, type WritingCheckListRow } from "./studioList";
import type { StoredWritingCheck } from "./schema";

/**
 * What Studio reads about AI writing checks (docs/decisions/0314), the voice reader's twin
 * (lib/voice/analysis/studioRead.ts). Everything is read under the author's own session, so
 * migration 130's editor policy decides the rows: finished checks, made after its cutoff, on a
 * course the caller edits. The learner's contact label is the one service-role read, on ids the
 * editor read already returned (contactLabels, the 0189 Decision 1 pattern).
 *
 * The caller's OWN checks are visible to them through 129's owner policy on any course, finished
 * or not, so `courseIds` (null for an admin) is always applied explicitly, and the list asks for
 * `status = 'done'` itself.
 */

export type WritingCheckListItem = WritingCheckListRow & {
  courseTitle: string;
  lessonTitle: string;
  learner: string;
};

const LIST_COLUMNS = "id, user_id, course_id, lesson_id, block_id, created_at";

/**
 * One page of finished checks, newest first. `courseIds` null = every course (an admin); an empty
 * list matches nothing. `filters.course`, when set, narrows further and must itself be in scope.
 */
export async function listWritingChecks(
  supabase: SupabaseClient,
  courseIds: string[] | null,
  filters: VoiceListFilters,
): Promise<{ items: WritingCheckListItem[]; total: number }> {
  const scope = filters.course ? [filters.course] : courseIds;
  if (scope && courseIds && !scope.every((c) => courseIds.includes(c))) return { items: [], total: 0 };
  if (scope && scope.length === 0) return { items: [], total: 0 };

  const from = (filters.page - 1) * VOICE_LIST_PAGE_SIZE;
  let query = supabase
    .from("writing_checks")
    .select(LIST_COLUMNS, { count: "exact" })
    .eq("status", "done")
    .order("created_at", { ascending: false })
    .range(from, from + VOICE_LIST_PAGE_SIZE - 1);
  if (scope) query = query.in("course_id", scope);
  const { data, error, count } = await query;
  if (error) throw new Error(error.message);

  const rows = (data ?? []).flatMap((r) => {
    const row = toWritingCheckListRow(r);
    return row ? [row] : [];
  });
  if (rows.length === 0) return { items: [], total: count ?? 0 };

  const [courses, lessons, labels] = await Promise.all([
    supabase.from("courses").select("id, title").in("id", [...new Set(rows.map((r) => r.courseId))]),
    supabase.from("lessons").select("id, title").in("id", [...new Set(rows.map((r) => r.lessonId))]),
    contactLabels(rows.map((r) => r.userId)),
  ]);
  if (courses.error) throw new Error(courses.error.message);
  if (lessons.error) throw new Error(lessons.error.message);
  const courseTitle = new Map((courses.data ?? []).map((c) => [c.id as string, c.title as string]));
  const lessonTitle = new Map((lessons.data ?? []).map((l) => [l.id as string, l.title as string]));

  return {
    total: count ?? rows.length,
    items: rows.map((r) => ({
      ...r,
      courseTitle: courseTitle.get(r.courseId) ?? "Unknown course",
      lessonTitle: lessonTitle.get(r.lessonId) ?? "Unknown lesson",
      learner: labels.get(r.userId) || "Unknown learner",
    })),
  };
}

export type WritingCheckDetail = WritingCheckListRow & {
  body: string;
  result: StoredWritingCheck;
  /** The task as authored in the version the check was made against; null when it no longer reads. */
  prompt: string | null;
  promptVersion: string | null;
  model: string | null;
};

/**
 * One finished check, as RLS shows it to this caller. Null when it does not exist, is not done, or
 * its result does not read. The page still checks can_edit_course: the owner policy shows a caller
 * their own checks on courses they do not edit.
 */
export async function readWritingCheck(supabase: SupabaseClient, checkId: string): Promise<WritingCheckDetail | null> {
  const { data, error } = await supabase
    .from("writing_checks")
    .select(`${LIST_COLUMNS}, lesson_version_id, body, status, result, prompt_version, model`)
    .eq("id", checkId)
    .maybeSingle();
  if (error) {
    // A malformed id is a cast error, and to the page the same as "no such check".
    if (error.code === "22P02") return null;
    throw new Error(error.message);
  }
  const row = toWritingCheckListRow(data);
  if (!row || !data || data.status !== "done" || typeof data.body !== "string") return null;
  const result = parseStoredWritingCheck(data.result, data.body);
  if (!result) return null;

  const version = await supabase
    .from("lesson_versions")
    .select("document")
    .eq("id", data.lesson_version_id as string)
    .maybeSingle();
  // A failed version read costs the task line, never the page.
  if (version.error) console.error("writing check version:", version.error.message);

  return {
    ...row,
    body: data.body,
    result,
    prompt: version.data ? writingTaskPrompt(version.data.document, row.blockId) : null,
    promptVersion: (data.prompt_version as string | null) ?? null,
    model: (data.model as string | null) ?? null,
  };
}
