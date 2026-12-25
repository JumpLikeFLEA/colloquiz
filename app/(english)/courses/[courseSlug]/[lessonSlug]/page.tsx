import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { parseSurfaceLang, SURFACE_LANG_COOKIE } from "@/lib/alliengll/surfaceLang";
import { getPublicLesson } from "@/lib/publicLesson";
import { getPublicCourse } from "@/lib/coursePage";
import { getNextCatalogueCourse } from "@/lib/publicCatalogue";
import type { LessonCourseContext } from "@/lib/courseCompletion";
import { failSoft } from "@/lib/failSoft";
import { getSignedInAccount } from "@/lib/signedInAccount";
import { getCourseAttemptSummary, getLessonVersionAttempts, getLessonVersionListens } from "@/lib/courseAttempts";
import type { RecordedAttempt } from "@/lib/lessonPlayer/restore";
import { bestScoreForLesson, lessonNav, type AttemptsByLessonSlug } from "@/lib/coursePageProgress";
import { getVoiceTasksContext } from "@/lib/voiceTaskContext";
import { getWritingTasksContext } from "@/lib/writingTaskContext";
import { getWritingCheckContext, hasWritingTask } from "@/lib/writingCheckContext";
import { getAskTeacherOptions } from "@/lib/askTeacher/askTeacherServer";
import { homeworkForLesson, homeworkPillText } from "@/lib/homework/homework";
import { getMyHomework } from "@/lib/homework/homeworkServer";
import { AccountPill } from "../../../AccountPill";
import { LessonBand } from "./LessonBand";
import { LessonPageClient } from "./LessonPageClient";
import { LessonUnavailable } from "./LessonUnavailable";
import { buyPath } from "@/lib/payments/checkout";
import { getActiveOffers, paymentsOn } from "@/lib/payments/checkoutServer";
import { whatsNextPath } from "@/lib/whatsNext/entry";
import { SignedInLesson } from "./SignedInLesson";
import { StripBackLink } from "./StripBackLink";
import { lessonCopyPayload } from "./lessonCopyPayload";

/**
 * PLAY-006 — the first genuinely public read path. Replaces SHELL-007's
 * placeholder (which deliberately read no data, to prove the route group and
 * layout in isolation). Reads with the anon key and no session for an
 * anonymous visitor, or that caller's own JWT when signed in — see
 * lib/publicLesson.ts for how `state` is decided. This Server Component
 * fetches `next/headers` cookies via lib/supabase/server.ts, which makes the
 * route dynamic — correct for now (docs/decisions/0056): any future caching
 * of this route may only ever cache the free-sample case, never a
 * caller-specific entitlement result.
 *
 * attemptId is generated here, per request, server-side (docs/decisions/0029
 * Decision 1) — never derived from anything the client sends. The player keeps
 * the first one it gets for the life of its mount, so the EN/RU switch's
 * re-render does not start a second attempt (docs/decisions/0364).
 *
 * The saved EN/RU choice is read once here and handed to everything that
 * speaks: the band and its switch, the denied screens, the strip's back link,
 * the pill, the voice context, the writing check's headline, and the player,
 * which gets the Russian strings it can draw as plain JSON
 * (`lessonCopyPayload`, docs/decisions/0364).
 */
// SHELL-009 — title/description visible for every lesson regardless of
// entitlement (docs/handoff.md, "Preview, precisely"), so this reads the
// same "not_available" (paid) state as the page and still returns real
// metadata for it, not a placeholder. og:image comes from the co-located
// opengraph-image.tsx; cache() (lib/publicLesson.ts) dedupes the repeat
// getPublicLesson call between this function and the page component.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ courseSlug: string; lessonSlug: string }>;
}): Promise<Metadata> {
  const { courseSlug, lessonSlug } = await params;
  const lesson = await getPublicLesson(courseSlug, lessonSlug);
  if (lesson.state === "not_found") return {};

  return {
    title: lesson.title,
    description: lesson.description ?? undefined,
  };
}

export default async function LessonPage({
  params,
}: {
  params: Promise<{ courseSlug: string; lessonSlug: string }>;
}) {
  const { courseSlug, lessonSlug } = await params;
  // SHELL-037: the three reads that need nothing from each other start together.
  // PROG-008 (docs/decisions/0209): the course's lessons and their SQL states
  // come from the course page's own read (cached per request), which replaces
  // getLessonNav's lessons read here: the same published lessons in the same
  // ordinal-then-slug order, so "Lesson N of M" is unchanged. SHELL-019
  // (docs/decisions/0086): the account chip, in the saved language since
  // docs/decisions/0364. The cost: a request for a lesson slug that
  // does not exist now also reads the course and the account before its 404.
  const [lesson, course, signedIn, cookieStore] = await Promise.all([
    getPublicLesson(courseSlug, lessonSlug),
    getPublicCourse(courseSlug),
    getSignedInAccount(),
    cookies(),
  ]);
  const lang = parseSurfaceLang(cookieStore.get(SURFACE_LANG_COOKIE)?.value);

  if (lesson.state === "not_found") notFound();

  const navInfo = course.state === "ok" ? lessonNav(course.lessons, lessonSlug) : null;
  const nav = navInfo && {
    position: navInfo.position,
    total: navInfo.total,
    next: navInfo.next ? { slug: navInfo.next.slug, title: navInfo.next.title } : null,
  };
  const lessonPath = `/courses/${courseSlug}/${lessonSlug}`;
  const bandFor = (homework: string | null) => (
    <LessonBand
      courseSlug={courseSlug}
      courseTitle={lesson.courseTitle}
      title={lesson.title}
      description={lesson.description}
      position={nav && { index: nav.position, total: nav.total }}
      estimatedMinutes={lesson.estimatedMinutes}
      itemCount={lesson.itemCount}
      homework={homework}
      account={signedIn && <AccountPill account={signedIn} lang={lang} />}
      lang={lang}
    />
  );

  // TCH-005 (docs/decisions/0152): a signed-in learner whose teacher assigned
  // this lesson (or its course) sees a "Homework" pill with the due date. A
  // failed read shows no pill rather than failing the lesson.
  if (lesson.state === "not_available") {
    // PAY-006 (docs/decisions/0317): a paid lesson of a self-paced course with an active
    // offer links to the checkout, while in-app payments are on.
    const sellable =
      lesson.access === "needs_entitlement" && course.state === "ok" && course.format === "self_paced" && paymentsOn();
    const [homework, offers] = await Promise.all([
      signedIn ? getHomeworkPill(lesson.courseId, lessonSlug) : null,
      sellable ? getActiveOffers(lesson.courseId) : [],
    ]);
    const buyHref =
      offers.length === 0
        ? null
        : signedIn
          ? buyPath(courseSlug)
          : `/login?${new URLSearchParams({ next: buyPath(courseSlug) }).toString()}`;
    // docs/decisions/0079 D8; ANON-011's sign-in prompt (0104). The course
    // editor's "Visitor view" renders the same component (AUTH-009).
    return (
      <main className="grid-paper flex-1">
        <LessonUnavailable
          band={bandFor(homework)}
          courseSlug={courseSlug}
          lessonPath={lessonPath}
          state={lesson}
          buyHref={buyHref}
          lang={lang}
        />
      </main>
    );
  }

  const attemptId = crypto.randomUUID();

  // VOICE-005 (docs/decisions/0111) — read only when the lesson has a voice
  // task, so every other lesson pays nothing for it.
  const hasVoiceTask = lesson.document.some(
    (block) => typeof block === "object" && block !== null && (block as { kind?: unknown }).kind === "task" &&
      (block as { type?: unknown }).type === "voice",
  );

  // SHELL-037: everything the playable lesson needs beyond the lesson itself,
  // started together. Each read is made only for who needs it, as before: an
  // anonymous visitor pays for none of the learner's reads.
  // - TCH-006 (docs/decisions/0153): the teachers this student may ask about
  //   the lesson. A learner nobody qualifies for gets no link and downloads no
  //   dialog code. Strict, as it was.
  // - PLAY-019 (docs/decisions/0210): this version's earlier attempts, so the
  //   strip and the completion card count exercises answered on an earlier
  //   visit; a failed read counts nothing as answered.
  // - docs/decisions/0088: the same "Best" the course page shows for this
  //   lesson; a failed read shows no note rather than failing the lesson.
  // - PROG-008: the next catalogue course, for the completion card.
  // - PLAY-027 (docs/decisions/0310): this version's clips already listened,
  //   so a reload keeps them; a failed read counts none as listened.
  const whatsNext = whatsNextPath(courseSlug);
  const [homework, ask, earlierAttempts, summary, nextCourse, voiceTasks, writingTasks, earlierListens, writingCheck] = await Promise.all([
    signedIn ? getHomeworkPill(lesson.courseId, lessonSlug) : null,
    signedIn ? getAskTeacherOptions(lesson.lessonId) : null,
    signedIn
      ? failSoft("failed to read the lesson's earlier attempts", () => getLessonVersionAttempts(lesson.lessonVersionId), [] as RecordedAttempt[])
      : ([] as RecordedAttempt[]),
    signedIn
      ? failSoft("failed to read the lesson's best score", () => getCourseAttemptSummary(lesson.courseId), null as AttemptsByLessonSlug | null)
      : null,
    // PROG-028: a course the spec lists offers "What's next?" instead, so it needs no catalogue read.
    whatsNext ? null : getNextCatalogueCourse(courseSlug),
    hasVoiceTask ? getVoiceTasksContext(lesson.lessonId, lesson.courseId, lesson.state === "ok", lessonPath, lang) : undefined,
    // WRITE-002 (docs/decisions/0225): only a signed-in visitor on a lesson with a ticked writing task.
    signedIn ? getWritingTasksContext(lesson.lessonId, lesson.document) : undefined,
    signedIn
      ? failSoft("failed to read the lesson's listens", () => getLessonVersionListens(lesson.lessonVersionId), [] as string[])
      : ([] as string[]),
    // WRITE-010 (docs/decisions/0313): undefined while WRITING_ANALYSIS_MODE is off or the lesson
    // has no writing task; a visitor gets the sign-in line and no read.
    getWritingCheckContext(lesson.lessonId, lesson.document, Boolean(signedIn), lessonPath, lang),
  ]);
  const band = bandFor(homework);
  const previousBestPercent = summary ? bestScoreForLesson(lessonSlug, summary) : null;

  // PROG-008: what the completion card needs to say "Course complete" and
  // where to go next. A signed-in learner whose summary failed to read gets
  // no context, and the card falls back to the next lesson in course order,
  // rather than deciding completion from an empty map.
  const courseContext: LessonCourseContext | undefined =
    course.state === "ok" && (!lesson.isSignedIn || summary)
      ? {
          title: course.title,
          lessonSlug,
          lessons: course.lessons.map((l) => ({
            slug: l.slug,
            title: l.title,
            state: l.state,
            versionId: course.versionIds[l.slug] ?? null,
            itemCount: l.itemCount,
            audioCount: l.audioCount,
          })),
          attempts: lesson.isSignedIn ? summary : null,
          nextCourse,
          whatsNextHref: whatsNext,
        }
      : undefined;

  const pageProps = {
    header: band,
    backLink: <StripBackLink courseSlug={courseSlug} lang={lang} />,
    lang,
    // Only the sections this page can draw travel, and only in Russian (null for English).
    copy: lessonCopyPayload(lang, {
      voice: hasVoiceTask,
      writing: hasWritingTask(lesson.document),
      askTeacher: Boolean(ask),
      signedIn: lesson.isSignedIn,
      whatsNext: Boolean(courseContext?.whatsNextHref),
    }),
    document: lesson.document,
    lessonTitle: lesson.title,
    attemptId,
    courseSlug,
    nextLesson: nav?.next ?? null,
    lessonVersionId: lesson.lessonVersionId,
    isSignedIn: lesson.isSignedIn,
    lessonPath,
    previousBestPercent,
    earlierAttempts,
    earlierListens,
    voiceTasks,
    writingTasks,
    writingCheck,
    course: courseContext,
  };

  // PROG-022 (docs/decisions/0246, 0248): every signed-in learner gets the
  // lazy signed-in client (the strip's notebook button); a student with a
  // teacher to ask also gets the "Ask the teacher" links in it (TCH-006,
  // docs/decisions/0153). A signed-out visitor gets the page client untouched.
  if (lesson.isSignedIn) {
    return (
      <SignedInLesson
        {...pageProps}
        notebook={{
          lessonId: lesson.lessonId,
          courseId: lesson.courseId,
          courseTitle: lesson.courseTitle,
          lessonTitle: lesson.title,
          lessonPath,
        }}
        askTeacher={
          ask
            ? {
                studentId: ask.studentId,
                teachers: ask.teachers,
                course: { slug: courseSlug, title: lesson.courseTitle },
                lesson: { id: lesson.lessonId, slug: lessonSlug, title: lesson.title },
                versionId: lesson.lessonVersionId,
              }
            : undefined
        }
      />
    );
  }
  return <LessonPageClient {...pageProps} />;
}


async function getHomeworkPill(courseId: string, lessonSlug: string): Promise<string | null> {
  try {
    const h = homeworkForLesson(await getMyHomework(), courseId, lessonSlug);
    return h ? homeworkPillText(h, new Date()) : null;
  } catch (err) {
    console.error("failed to read the lesson's homework", err);
    return null;
  }
}
