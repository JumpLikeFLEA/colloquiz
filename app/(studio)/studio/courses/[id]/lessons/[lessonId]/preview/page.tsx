import { notFound, redirect } from "next/navigation";
import { lessonPreviewHref } from "@/lib/lessonPreviewHref";

// docs/decisions/0276: the lesson preview moved to the learner's surface,
// /preview/lessons/<lessonId>?version=…, which draws the lesson page itself
// (AUTH-005's preview here drew the bare player inside Studio's shell). This
// URL stays so old links and bookmarks land there; that page does the gate.
export default async function LessonPreviewRedirect({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; lessonId: string }>;
  searchParams: Promise<{ version?: string }>;
}) {
  const { lessonId } = await params;
  const { version } = await searchParams;
  if (!version) notFound();
  redirect(lessonPreviewHref(lessonId, version));
}
