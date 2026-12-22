import Link from "next/link";
import { notFound } from "next/navigation";
import { canEnterStudio, canEditCourse, getCourseAccess } from "@/lib/courseAccess";
import { createClient } from "@/lib/supabase/server";
import { contactLabels } from "@/lib/voice/analysis/studioRead";
import { checkHeadline } from "@/lib/writing/analysis/headlineText";
import { isCheckId } from "@/lib/writing/analysis/studioList";
import { readWritingCheck } from "@/lib/writing/analysis/studioRead";
import { WritingCheckResult } from "@/app/components/lesson-player/blocks/writingCheck/WritingCheckResult";
import { LocalTime } from "@/app/(studio)/studio/courses/[id]/LocalTime";

// /studio/writing-checks/[checkId] — one finished AI check on a writing task (docs/decisions/0314):
// the task, then the learner's own result view (WritingCheckResult, the card's, which carries the
// checked text with its marks), read only. The check is read under the caller's session and then
// checked with can_edit_course: a check that is the caller's OWN on a course they do not edit is
// visible to them through 129's owner policy, and is not theirs to review here. A check that is not
// there, not finished, or not the caller's to review, is the same 404.

export const metadata = { title: "AI feedback on writing" };

export default async function WritingCheckDetailPage({ params }: { params: Promise<{ checkId: string }> }) {
  const access = await getCourseAccess();
  if (!canEnterStudio(access)) notFound();

  const { checkId } = await params;
  if (!isCheckId(checkId)) notFound();
  const supabase = await createClient();
  const check = await readWritingCheck(supabase, checkId);
  if (!check || !(await canEditCourse(check.courseId))) notFound();

  const [course, lesson, labels] = await Promise.all([
    supabase.from("courses").select("title").eq("id", check.courseId).maybeSingle(),
    supabase.from("lessons").select("title").eq("id", check.lessonId).maybeSingle(),
    contactLabels([check.userId]),
  ]);
  const learner = labels.get(check.userId) || "Unknown learner";

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <Link href="/studio/writing-checks" className="text-sm text-muted-foreground hover:text-foreground">
        ← AI feedback on writing
      </Link>

      <header className="space-y-1">
        <h1 className="text-xl font-bold text-foreground break-all">{learner}</h1>
        <p className="text-sm text-muted-foreground break-words">
          {course.data?.title ?? "Unknown course"} · {lesson.data?.title ?? "Unknown lesson"}
        </p>
        <p className="text-xs text-muted-foreground">
          Checked <LocalTime iso={check.checkedAt} />
        </p>
      </header>

      {check.prompt && (
        <section className="rounded-2xl border border-border bg-card px-4 py-3 space-y-1">
          <p className="text-xs font-medium text-muted-foreground">Task</p>
          <p className="text-sm text-foreground whitespace-pre-line break-words">{check.prompt}</p>
        </section>
      )}

      <section className="rounded-2xl border border-border bg-card px-4 py-4 space-y-3">
        <WritingCheckResult body={check.body} result={check.result} headline={checkHeadline(checkId, check.body, check.result)} />
        {(check.model || check.promptVersion) && (
          <p className="text-xs text-muted-foreground break-words">
            {[check.model, check.promptVersion].filter(Boolean).join(" · ")}
          </p>
        )}
      </section>
    </div>
  );
}
