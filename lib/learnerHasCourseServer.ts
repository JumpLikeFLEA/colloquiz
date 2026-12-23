import { authUserFrom } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { learnerHasCourse } from "@/lib/learnerHasCourse";

/**
 * docs/decisions/0353 — `learnerHasCourse` for the signed-in caller, under their own session.
 * Null when nobody is signed in. The landing (app/(english)/page.tsx) asks it only for a
 * signed-in non-editor, so a visitor and an editor pay nothing.
 */
export async function getLearnerHasCourse(): Promise<boolean | null> {
  const supabase = await createClient();
  const user = await authUserFrom(supabase);
  if (!user) return null;
  return learnerHasCourse(supabase, user.id);
}
