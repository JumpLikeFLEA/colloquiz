import { redirect } from "next/navigation";
import { lessonVisitorViewHref } from "@/lib/lessonPreviewHref";

// AUTH-029 (docs/decisions/0324): the Visitor view moved to the learner's surface,
// /preview/lessons/<lessonId>/visitor, which draws the lesson page's own denied screen
// full page (AUTH-009's view here drew it inside Studio's shell, in a frame). This URL
// stays so old links and bookmarks land there; that page does the gate.
export default async function LessonVisitorViewRedirect({
  params,
}: {
  params: Promise<{ id: string; lessonId: string }>;
}) {
  const { lessonId } = await params;
  redirect(lessonVisitorViewHref(lessonId));
}
