import "server-only";
import { authUserFrom } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signVoicePlaybackUrl } from "@/lib/voice/storage";
import { locateSlots, type ReadableLesson } from "@/lib/voice/beforeAfter";
import { getFinalAnalysis } from "@/lib/voice/analysis/learnerRead";

/**
 * The "What's next?" page's two recordings (docs/decisions/0354 Decision 8): the signed-in
 * learner's own self-paced takes on the course's `compare: before` and `compare: after` voice
 * tasks, and the final analysis's `summary` line. Every read runs under the learner's session,
 * as lib/finalScreen.ts does for a run: the published documents they can open, their own takes
 * (`user_id = me`, and `enrolment_id IS NULL`: a self-paced take, 094), URLs signed under the
 * bucket's policy. A self-paced take is one per learner and slot (094's partial unique index).
 *
 * Null draws no block: signed out, a slot not authored or not readable, a take missing, or one
 * whose audio the 6-month purge removed (they must both play). A failed read also draws nothing
 * and is logged: the block is a courtesy, never a reason for the page to fail.
 */
export type CourseRecordings = {
  before: { takeId: string; url: string | null };
  after: { takeId: string; url: string | null };
  /** Null while VOICE_ANALYSIS_MODE is off, or no finished final analysis exists. */
  summary: string | null;
};

export async function getCourseRecordings(courseId: string): Promise<CourseRecordings | null> {
  try {
    const supabase = await createClient();
    const user = await authUserFrom(supabase);
    if (!user) return null;

    const { data: lessons, error: lessonsErr } = await supabase
      .from("lessons")
      .select("id, slug, title, ordinal, archived_at, published_version_id")
      .eq("course_id", courseId)
      .not("published_version_id", "is", null);
    if (lessonsErr) throw new Error(lessonsErr.message);
    const versionIds = (lessons ?? []).map((l) => l.published_version_id as string);
    if (versionIds.length === 0) return null;
    const { data: versions, error: versionsErr } = await supabase.from("lesson_versions").select("id, document").in("id", versionIds);
    if (versionsErr) throw new Error(versionsErr.message);
    const documentByVersion = new Map((versions ?? []).map((v) => [v.id as string, v.document as unknown]));

    const readable: ReadableLesson[] = (lessons ?? []).flatMap((l) => {
      const document = documentByVersion.get(l.published_version_id as string);
      return Array.isArray(document)
        ? [{ lessonId: l.id, slug: l.slug, title: l.title, ordinal: l.ordinal, archived: l.archived_at !== null, document }]
        : [];
    });
    const slots = locateSlots(readable);
    if (!slots.before || !slots.after) return null;

    const { data: takes, error: takesErr } = await supabase
      .from("voice_submissions")
      .select("id, lesson_id, block_id, object_name")
      .eq("user_id", user.id)
      .is("enrolment_id", null)
      .in("lesson_id", [slots.before.lessonId, slots.after.lessonId]);
    if (takesErr) throw new Error(takesErr.message);
    const find = (s: { lessonId: string; blockId: string }) =>
      (takes ?? []).find((t) => t.lesson_id === s.lessonId && t.block_id === s.blockId && t.object_name);
    const before = find(slots.before);
    const after = find(slots.after);
    if (!before || !after) return null;

    const [beforeUrl, afterUrl, analysis] = await Promise.all([
      signVoicePlaybackUrl(supabase, before.object_name as string),
      signVoicePlaybackUrl(supabase, after.object_name as string),
      getFinalAnalysis(after.id),
    ]);
    return {
      before: { takeId: before.id, url: beforeUrl?.url ?? null },
      after: { takeId: after.id, url: afterUrl?.url ?? null },
      summary: analysis.kind === "done" ? analysis.analysis.summary : null,
    };
  } catch (err) {
    console.error("whats next: recordings read failed", err);
    return null;
  }
}
