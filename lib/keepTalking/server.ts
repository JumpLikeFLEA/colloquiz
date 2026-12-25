import "server-only";
import { cache } from "react";
import { authUserFrom } from "@/lib/auth";
import { failSoft } from "@/lib/failSoft";
import { parseVocabularyPage } from "@/lib/notebook/vocabulary";
import { createClient } from "@/lib/supabase/server";
import { bonusPool } from "./bonusWords";

/**
 * Keep Talking's reads (docs/decisions/0366), every one under the learner's own session; the service
 * role is never used. They decide who may open the game, not who may open a lesson: lesson access
 * stays in SQL (`_lesson_access_at`), and nothing here touches it.
 */

export type KeepTalkingAccess = {
  userId: string;
  /** A live grant (any source) or a live run enrolment on a published course, as /my's `isPurchased`. An access pass does not count (0362 Decision 4). */
  open: boolean;
  /** `courses.level` of the course in the learner's latest `lesson_opens` row, or null. */
  courseLevel: string | null;
};

type OpenRow = { lessons: { courses: { level: string | null } | null } | null };

/**
 * Who may open Keep Talking. Null when nobody is signed in. Throws when the grant or enrolment read
 * fails, so the learner gets the error page and never a locked game they paid to open; the course
 * level is a courtesy and is null on a failure. `cache()` makes /my's and the game's second call in
 * one request free.
 */
export const getKeepTalkingAccess = cache(async (): Promise<KeepTalkingAccess | null> => {
  const supabase = await createClient();
  const user = await authUserFrom(supabase);
  if (!user) return null;
  const [grants, enrolments, courseLevel] = await Promise.all([
    // 058: "revoked_at IS NULL is the one rule everywhere". Published courses only, the set /my's
    // main block lists (lib/learnerHomeData.ts, `status = 'published'`), so the two never disagree.
    supabase
      .from("course_entitlements")
      .select("course_id, courses!inner(status)")
      .eq("user_id", user.id)
      .is("revoked_at", null)
      .eq("courses.status", "published")
      .limit(1),
    supabase
      .from("run_enrolments")
      .select("run_id, course_runs!inner(courses!inner(status))")
      .eq("user_id", user.id)
      .is("revoked_at", null)
      .eq("course_runs.courses.status", "published")
      .limit(1),
    failSoft(
      "keep-talking: lesson_opens level failed",
      async () => {
        const { data, error } = await supabase
          .from("lesson_opens")
          .select("last_opened_at, lessons!inner(courses!inner(level))")
          .eq("user_id", user.id)
          .order("last_opened_at", { ascending: false })
          .limit(1);
        if (error) throw new Error(error.message);
        const row = (data ?? [])[0] as unknown as OpenRow | undefined;
        const level = row?.lessons?.courses?.level;
        return typeof level === "string" ? level : null;
      },
      null as string | null,
    ),
  ]);
  if (grants.error) throw new Error(grants.error.message);
  if (enrolments.error) throw new Error(enrolments.error.message);
  return { userId: user.id, open: (grants.data ?? []).length > 0 || (enrolments.data ?? []).length > 0, courseLevel };
});

/**
 * The bonus-word pool: up to 50 of the learner's Vocabulary phrases at random, inside the word rule
 * and with no Cyrillic (`my_vocabulary`, 136, one page of up to 1,000). A list longer than 1,000
 * words is truncated on purpose: the reply's `next` is ignored, because the pool is a random 50 and
 * the first 1,000 serve that as well as the whole list. Its siblings differ deliberately: the
 * account export (`vocabularyExportRows`, lib/accountExport.ts) rejects a reply with a next page,
 * since a partial export is worse than none (0250). The page wraps this in failSoft: a failure
 * means no words.
 */
export async function getBonusWords(): Promise<string[]> {
  const supabase = await createClient();
  const user = await authUserFrom(supabase);
  if (!user) return [];
  const { data, error } = await supabase.rpc("my_vocabulary", { p_limit: 1000 });
  if (error) throw new Error(error.message);
  const page = parseVocabularyPage(data, () => console.error("keep-talking: a my_vocabulary row does not read"));
  if (!page) throw new Error("my_vocabulary returned an unexpected shape");
  return bonusPool(page.words, Math.random);
}
