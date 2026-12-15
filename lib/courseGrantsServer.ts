import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { markPurchased, toGrantableCourse, toGrantee, type GrantableCourse, type GrantableCourseRow, type Grantee, type GranteeRow } from "./courseGrants";

// TCH-009 — the reads behind the linked student's "Course access" section and
// the course editor's "Granted access" list (087, docs/decisions/0164).
// course_entitlements is readable only by its own user, so both go through
// SECURITY DEFINER functions scoped to auth.uid().

/** The self-paced courses the caller edits, with this linked student's state
 * for each. Empty for a student who is not linked to the caller. */
export async function getGrantableCourses(studentId: string): Promise<GrantableCourse[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("teacher_grantable_courses", { p_student: studentId });
  if (error) throw new Error(error.message);
  const courses = ((data ?? []) as GrantableCourseRow[]).map(toGrantableCourse);
  return markPurchased(courses, await purchasedAmong(studentId, courses.filter((c) => c.state === "other").map((c) => c.courseId)));
}

/**
 * PAY-007 (docs/decisions/0319): which of these courses the student bought in the app. 087's
 * function says only 'other' (a purchase or an admin's grant), and course_entitlements is
 * readable only by its own user, so this one read uses the service role. It runs only on the
 * course ids that function has just returned for this student, so it is already scoped to a
 * linked student and a course the caller edits, and it returns a yes/no per course, no row (the
 * 0189 Decision 1 pattern). A failed read shows no pill, never a wrong one.
 */
async function purchasedAmong(studentId: string, courseIds: string[]): Promise<Set<string>> {
  if (courseIds.length === 0) return new Set();
  const { data, error } = await createAdminClient()
    .from("course_entitlements")
    .select("course_id")
    .eq("user_id", studentId)
    .in("course_id", courseIds)
    .eq("source", "purchase")
    .is("revoked_at", null);
  if (error) {
    console.error("course access: purchase read failed", error.code);
    return new Set();
  }
  return new Set((data ?? []).map((r) => r.course_id as string));
}

/** The caller's linked students with an active teacher grant on this course. */
export async function getCourseGrantees(courseId: string): Promise<Grantee[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("course_grantees", { p_course: courseId });
  if (error) throw new Error(error.message);
  return ((data ?? []) as GranteeRow[]).map(toGrantee);
}
