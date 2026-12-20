import { createClient } from "@/lib/supabase/server";
import type { WordsFilter, WordsPage } from "./studioWords";

export type WordsPageAnswer = WordsPage | { ok: false; error: string };

/**
 * AUTH-031: one page of a course's word list, under the caller's own session.
 * `studio_course_words_page` (139) checks the editor and answers `forbidden` otherwise; a
 * transport error is null.
 */
export async function fetchWordsPage(args: {
  courseId: string;
  query?: string | null;
  filter?: WordsFilter;
  page?: number;
}): Promise<WordsPageAnswer | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("studio_course_words_page", {
    p_course_id: args.courseId,
    p_query: args.query ?? null,
    p_filter: args.filter ?? "all",
    p_page: args.page ?? 1,
  });
  if (error) {
    console.error("studio_course_words_page:", error.message);
    return null;
  }
  return data as WordsPageAnswer;
}
