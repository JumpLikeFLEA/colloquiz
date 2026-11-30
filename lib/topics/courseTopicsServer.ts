import { createClient } from "@/lib/supabase/server";
import type { TopicOption } from "./courseTopics";

/**
 * AUTH-028 — what the course page's Topics section reads: every topic (the table is
 * public to read, 116) and the codes this course has. Throws on a failed read; the page
 * catches it and leaves the section out rather than showing an empty list that looks
 * like "no topics exist".
 */
export async function getCourseTopicsView(courseId: string): Promise<{ topics: TopicOption[]; linked: string[]; canManage: boolean }> {
  const supabase = await createClient();
  const [topicsRes, linkedRes, manageRes] = await Promise.all([
    supabase.from("topics").select("code, label_en, label_ru, position, archived_at").order("position"),
    supabase.from("course_topics").select("topic_code").eq("course_id", courseId),
    supabase.rpc("can_manage_topics"),
  ]);
  if (topicsRes.error) throw new Error(topicsRes.error.message);
  if (linkedRes.error) throw new Error(linkedRes.error.message);
  return {
    topics: (topicsRes.data ?? []).map((r) => ({
      code: r.code as string,
      labelEn: r.label_en as string,
      labelRu: r.label_ru as string,
      position: r.position as number,
      archivedAt: (r.archived_at as string | null) ?? null,
    })),
    linked: (linkedRes.data ?? []).map((r) => r.topic_code as string),
    canManage: manageRes.data === true,
  };
}
