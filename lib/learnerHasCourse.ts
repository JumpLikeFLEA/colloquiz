import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * docs/decisions/0353 — whether a signed-in learner has a course yet, which
 * decides where their `/` goes: `/my` when they do, the landing when they
 * don't (lib/postSignInDest.ts `landingRedirect`). A new account's `/my` is an
 * empty list with its quiz and catalogue buttons at the bottom; the landing
 * leads with "Start for free" and the course stage.
 *
 * "A course" is close to what /my lists (lib/learnerHome.ts `listedCourses`):
 * an answered exercise (`lesson_attempts`, 048), a listened clip
 * (`lesson_listens`, 126; a started lesson since 135), a live run enrolment
 * (`run_enrolments`, 058, `revoked_at` null) or a grant (`course_entitlements`,
 * 041). All four are owner-read under RLS, so four head+count reads under the
 * learner's own session are the whole payload. Two gaps, both accepted in
 * 0353: a lesson with no exercise or clip that was only opened counts on /my
 * but not here (that learner sees the landing), and a row on a course no
 * longer published counts here but not on /my (that learner sees /my empty,
 * as everyone did before 0353).
 *
 * It decides only where to SEND, never what anyone may open. So any failed
 * read answers `true`: the learner goes to /my, the behaviour before 0353,
 * rather than being kept on the landing by a database hiccup.
 */
export async function learnerHasCourse(supabase: SupabaseClient, userId: string): Promise<boolean> {
  try {
    const head = { head: true, count: "exact" } as const;
    const reads = await Promise.all([
      supabase.from("lesson_attempts").select("id", head).eq("user_id", userId).limit(1),
      supabase.from("lesson_listens").select("block_id", head).eq("user_id", userId).limit(1),
      supabase.from("run_enrolments").select("run_id", head).eq("user_id", userId).is("revoked_at", null).limit(1),
      supabase.from("course_entitlements").select("course_id", head).eq("user_id", userId).limit(1),
    ]);
    const failed = reads.find((r) => r.error || r.count === null);
    if (failed) {
      console.error("learnerHasCourse: a read failed", failed.error);
      return true;
    }
    return reads.some((r) => (r.count ?? 0) > 0);
  } catch (err) {
    console.error("learnerHasCourse: a read threw", err);
    return true;
  }
}
