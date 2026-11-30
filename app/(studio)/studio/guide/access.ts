import { notFound } from "next/navigation";
import { canEnterStudio, getCourseAccess } from "@/lib/courseAccess";
import { canImportCourse } from "@/lib/courseImport/access";
import { canManageTopics } from "@/lib/topics/adminServer";
import type { GuideReader } from "@/lib/studioGuide/articles";

// The Guide's gate (TCH-015). The Studio layout already 404s a non-editor; this
// repeats it for the page (the inbox does the same) and returns who is
// reading, so an article's audience (0206 Decision 8) is decided in one place.
export async function guideReader(): Promise<GuideReader> {
  const access = await getCourseAccess();
  if (!canEnterStudio(access)) notFound();
  const [canImport, topics] = await Promise.all([canImportCourse(), canManageTopics()]);
  return { isAdmin: access.isAdmin, canImport, canManageTopics: topics };
}
