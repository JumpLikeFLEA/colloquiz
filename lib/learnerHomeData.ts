import { authUserFrom } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { failSoft } from "@/lib/failSoft";
import { getPublicCourse } from "@/lib/coursePage";
import { getLastOpenedLessonSlug } from "@/lib/courseAttempts";
import { needsLastOpened, pickContinueLesson } from "@/lib/continueLesson";
import { latestOpenByCourse, type OpenRow } from "@/lib/myLearning/lastOpened";
import { attemptsFromSummaryRows, courseProgress, type AttemptsByLessonSlug, type CourseProgress } from "@/lib/coursePageProgress";
import {
  feedbackItems,
  listedCourses,
  nextCall,
  type FeedbackItem,
  type FeedbackRow,
  type HomeCall,
  type HomeCourse,
  type HomeEnrolment,
} from "@/lib/learnerHome";

/**
 * PROG-002 (docs/decisions/0120) — the learner home's reads. Every read runs
 * under the learner's own session and is scoped by the existing RLS and
 * SECURITY DEFINER readers; nothing here widens or re-decides it:
 *   - courses "published read" (028): the published catalogue;
 *   - get_course_attempt_summary (050), once per published course: the
 *     learner's own best score per lesson, across every lesson version.
 *     This is how "attempted" is found without a new SQL function: a
 *     lesson_attempts embed through lesson_versions loses attempts on a
 *     superseded version (050's header);
 *   - run_enrolments "owner read" (058), non-revoked rows only;
 *   - course_entitlements "owner read" (041);
 *   - getPublicCourse (lib/coursePage.ts): each listed course's published
 *     lessons with their SQL states (055 course_lesson_states);
 *   - course_calls (058), only for courses with an extended enrolment;
 *   - writing_submissions + writing_feedback "owner reads published" (109), fail-soft;
 *   - voice_submissions + voice_feedback "owner reads published" (060),
 *     and run_final_comments "owner reads published" (061).
 *
 * The voice and final-comment reads also filter `user_id = me`, and the
 * feedback read filters `published_at IS NOT NULL`: the "editor read"
 * policies on those tables return OTHER learners' rows and drafts to a
 * learner who is also an editor of the course (060:183-213, 061:81-91).
 * Those filters only drop rows.
 */

export type HomeCourseCard = {
  course: HomeCourse;
  enrolments: HomeEnrolment[];
  granted: boolean;
  progress: CourseProgress;
  /** PROG-003: where "Continue" opens; null until the learner is engaged with the course. */
  continueLesson: { slug: string; title: string } | null;
  /** docs/decisions/0362: the latest `lesson_opens.last_opened_at` over the course; null when none. */
  lastOpenedAt: string | null;
  /** docs/decisions/0362: the published lessons in course order, complete per 0143, open per SQL (055). */
  lessons: { slug: string; title: string; complete: boolean; open: boolean }[];
};

export type LearnerHome = {
  courses: HomeCourseCard[];
  nextCall: (HomeCall & { courseSlug: string; courseTitle: string }) | null;
  feedback: FeedbackItem[];
};

type EnrolmentRow = {
  run_id: string;
  tier: "basic" | "extended";
  course_runs: { title: string | null; starts_at: string; course_id: string };
};

type CourseRef = { slug: string; title: string } | null;

type VoiceRow = {
  id: string;
  lessons: { slug: string; title: string } | null;
  courses: CourseRef;
  voice_feedback: { body: unknown; published_at: string | null } | null;
};

type WritingRow = {
  id: string;
  lessons: { slug: string; title: string } | null;
  courses: CourseRef;
  writing_feedback: { body: unknown; published_at: string | null } | null;
};

type FinalRow = { run_id: string; body: unknown; published_at: string | null; courses: CourseRef };

/** Null when nobody is signed in; the page redirects to sign-in then. */
export async function getLearnerHome(now: Date): Promise<LearnerHome | null> {
  const supabase = await createClient();
  const user = await authUserFrom(supabase);
  if (!user) return null;

  const { data: courseRows, error: coursesErr } = await supabase
    .from("courses")
    .select("id, slug, title, level, cover_image_url, format")
    .eq("status", "published")
    .order("created_at", { ascending: true });
  if (coursesErr) throw new Error(coursesErr.message);
  const published: HomeCourse[] = (courseRows ?? []).map((c) => ({
    id: c.id,
    slug: c.slug,
    title: c.title,
    level: c.level,
    coverImageUrl: c.cover_image_url,
    format: c.format === "cohort" ? "cohort" : "self_paced",
  }));

  const [summaries, enrolmentsRes, grantsRes, voiceRes, finalRes, writingRows, lastOpenedAt] = await Promise.all([
    Promise.all(
      published.map(async (c) => {
        const { data, error } = await supabase.rpc("get_course_attempt_summary", { p_course_id: c.id });
        if (error) throw new Error(error.message);
        return [c.id, attemptsFromSummaryRows(data ?? [])] as const;
      }),
    ),
    supabase
      .from("run_enrolments")
      .select("run_id, tier, course_runs!inner(title, starts_at, course_id)")
      .eq("user_id", user.id)
      .is("revoked_at", null),
    // 058: "revoked_at IS NULL is the one rule everywhere". A refunded or revoked grant is not a
    // purchase on /my's main block or Keep Talking (docs/decisions/0362).
    supabase.from("course_entitlements").select("course_id").eq("user_id", user.id).is("revoked_at", null),
    supabase
      .from("voice_submissions")
      .select("id, lessons(slug, title), courses(slug, title), voice_feedback!inner(body, published_at)")
      .eq("user_id", user.id)
      .not("voice_feedback.published_at", "is", null),
    supabase
      .from("run_final_comments")
      .select("run_id, body, published_at, courses(slug, title)")
      .eq("user_id", user.id)
      .not("published_at", "is", null),
    // WRITE-005 (0225 Decision 14): a courtesy read, left out when it fails (migration 109 not
    // yet on this database, a transient error), so /my still renders its other feedback.
    failSoft(
      "/my: writing_feedback failed",
      async () => {
        const { data, error } = await supabase
          .from("writing_submissions")
          .select("id, lessons(slug, title), courses(slug, title), writing_feedback!inner(body, published_at)")
          .eq("user_id", user.id)
          .not("writing_feedback.published_at", "is", null);
        if (error) throw new Error(error.message);
        return (data ?? []) as unknown as WritingRow[];
      },
      [] as WritingRow[],
    ),
    // docs/decisions/0362: which course was opened last, for the main block. One read over the
    // learner's own `lesson_opens` (056, owner-read RLS); a courtesy, so a failure only leaves the
    // courses in the home's order.
    failSoft(
      "/my: lesson_opens failed",
      async () => {
        const { data, error } = await supabase
          .from("lesson_opens")
          .select("last_opened_at, lessons!inner(course_id)")
          .eq("user_id", user.id)
          .order("last_opened_at", { ascending: false });
        if (error) throw new Error(error.message);
        return latestOpenByCourse((data ?? []) as unknown as OpenRow[]);
      },
      new Map<string, string>(),
    ),
  ]);
  if (enrolmentsRes.error) throw new Error(enrolmentsRes.error.message);
  if (grantsRes.error) throw new Error(grantsRes.error.message);
  if (voiceRes.error) throw new Error(voiceRes.error.message);
  if (finalRes.error) throw new Error(finalRes.error.message);

  const attemptsByCourse = new Map<string, AttemptsByLessonSlug>(summaries);
  const attempted = new Set(summaries.filter(([, a]) => Object.keys(a).length > 0).map(([id]) => id));
  const enrolments: HomeEnrolment[] = ((enrolmentsRes.data ?? []) as unknown as EnrolmentRow[]).map((e) => ({
    courseId: e.course_runs.course_id,
    runId: e.run_id,
    runTitle: e.course_runs.title,
    runStartsAt: e.course_runs.starts_at,
    tier: e.tier,
  }));
  const granted = new Set((grantsRes.data ?? []).map((g) => g.course_id as string));
  const listed = listedCourses(published, attempted, enrolments, granted);

  const [cards, callLists] = await Promise.all([
    Promise.all(
      listed.map(async (l): Promise<HomeCourseCard | null> => {
        const course = await getPublicCourse(l.course.slug);
        if (course.state === "not_found") return null;
        const attempts = attemptsByCourse.get(l.course.id) ?? {};
        const lastOpenedSlug = needsLastOpened(course.lessons, attempts)
          ? await getLastOpenedLessonSlug(supabase, l.course.id)
          : null;
        const pick = pickContinueLesson(course.lessons, attempts, lastOpenedSlug);
        return {
          continueLesson: pick ? { slug: pick.slug, title: pick.title } : null,
          lastOpenedAt: lastOpenedAt.get(l.course.id) ?? null,
          lessons: course.lessons.map((lesson) => ({
            slug: lesson.slug,
            title: lesson.title,
            complete: attempts[lesson.slug]?.complete === true,
            open: lesson.state === "open",
          })),
          course: l.course,
          enrolments: l.enrolments,
          granted: l.granted,
          progress: courseProgress(course.lessons, attempts),
        };
      }),
    ),
    Promise.all(
      listed
        .filter((l) => l.enrolments.some((e) => e.tier === "extended"))
        .map(async (l) => {
          const { data, error } = await supabase.rpc("course_calls", { p_course_id: l.course.id });
          if (error) throw new Error(error.message);
          return ((data ?? []) as { call_id: string; run_id: string; starts_at: string; meet_url: string; title: string | null }[]).map(
            (c): HomeCall => ({
              id: c.call_id,
              runId: c.run_id,
              courseId: l.course.id,
              startsAt: c.starts_at,
              meetUrl: c.meet_url,
              title: c.title,
            }),
          );
        }),
    ),
  ]);

  const call = nextCall(callLists.flat(), enrolments, now);
  const callCourse = call ? published.find((c) => c.id === call.courseId) : undefined;

  const rows: FeedbackRow[] = [
    ...((voiceRes.data ?? []) as unknown as VoiceRow[])
      .filter((r) => r.voice_feedback?.published_at)
      .map(
        (r): FeedbackRow => ({
          kind: "voice",
          submissionId: r.id,
          courseSlug: r.courses?.slug ?? null,
          courseTitle: r.courses?.title ?? null,
          lessonSlug: r.lessons?.slug ?? null,
          lessonTitle: r.lessons?.title ?? null,
          publishedAt: r.voice_feedback!.published_at!,
          body: r.voice_feedback!.body,
        }),
      ),
    ...writingRows
      .filter((r) => r.writing_feedback?.published_at)
      .map(
        (r): FeedbackRow => ({
          kind: "writing",
          submissionId: r.id,
          courseSlug: r.courses?.slug ?? null,
          courseTitle: r.courses?.title ?? null,
          lessonSlug: r.lessons?.slug ?? null,
          lessonTitle: r.lessons?.title ?? null,
          publishedAt: r.writing_feedback!.published_at!,
          body: r.writing_feedback!.body,
        }),
      ),
    ...((finalRes.data ?? []) as unknown as FinalRow[])
      .filter((r) => r.published_at)
      .map(
        (r): FeedbackRow => ({
          kind: "final",
          runId: r.run_id,
          courseSlug: r.courses?.slug ?? null,
          courseTitle: r.courses?.title ?? null,
          publishedAt: r.published_at!,
          body: r.body,
        }),
      ),
  ];

  return {
    courses: cards.filter((c): c is HomeCourseCard => c !== null),
    nextCall: call && callCourse ? { ...call, courseSlug: callCourse.slug, courseTitle: callCourse.title } : null,
    feedback: feedbackItems(rows, (key) => console.error(`feedback ${key} does not parse as FeedbackContent`)),
  };
}
