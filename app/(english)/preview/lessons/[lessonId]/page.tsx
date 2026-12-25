import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { canEditCourse } from "@/lib/courseAccess";
import { getLessonPreviewBody, getLessonPreviewHead } from "@/lib/lessonPreview";
import { getStudioWriteState } from "@/lib/studioWriteState";
import { writeLockFor } from "@/lib/studioWriteLock";
import { parseSurfaceLang, SURFACE_LANG_COOKIE } from "@/lib/alliengll/surfaceLang";
import { parseVoiceAnalysisMode, type VoiceTasksContext } from "@/lib/voice/taskContext";
import { getWritingCheckContext, hasWritingTask } from "@/lib/writingCheckContext";
import { LessonBand } from "@/app/(english)/courses/[courseSlug]/[lessonSlug]/LessonBand";
import { LessonPageClient } from "@/app/(english)/courses/[courseSlug]/[lessonSlug]/LessonPageClient";
import { StripBackLink } from "@/app/(english)/courses/[courseSlug]/[lessonSlug]/StripBackLink";
import { lessonCopyPayload } from "@/app/(english)/courses/[courseSlug]/[lessonSlug]/lessonCopyPayload";
import { PreviewBar } from "./PreviewBar";

/**
 * docs/decisions/0276 — the author's lesson preview, on the learner's own
 * surface: this route group's root layout (the Alina Cher violet, its fonts,
 * grid paper and the theme script) and the lesson page's own
 * pieces (`LessonBand`, `LessonPageClient` with its sticky strip, contents
 * rail and course-aware completion card), drawn as a visitor who isn't
 * signed in meets them, for one stored version. It replaces AUTH-005's
 * preview inside Studio, which drew the bare player in Studio's shell.
 *
 * Nothing is saved: no `lessonVersionId` (no attempt or open is recorded),
 * `preview` (no funnel event, an inert registration offer), voice tasks in
 * on-device practice, and no `lessonPath` (a writing task keeps no draft).
 * While WRITING_ANALYSIS_MODE is on, a writing task shows a visitor's sign-in
 * line for the AI check and the example after it is hidden (WRITE-010,
 * docs/decisions/0313 Decision 4), as on the lesson page.
 *
 * The lesson's chrome follows the saved EN/RU choice, with the switch in the
 * band, as a visitor's does (docs/decisions/0364). The PreviewBar above it is
 * Studio's and stays English.
 *
 * Gate: the lesson must be readable under the caller's session, then
 * `canEditCourse` on ITS course; anything else is the surface's 404, so the
 * page is not advertised. proxy.ts sends a signed-out caller to /login first.
 * RLS on lesson_versions is the boundary underneath both.
 */

type Params = { params: Promise<{ lessonId: string }>; searchParams: Promise<{ version?: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { lessonId } = await params;
  const head = await getLessonPreviewHead(lessonId).catch(() => null);
  return head ? { title: `Preview: ${head.title}` } : {};
}

export default async function LessonPreviewPage({ params, searchParams }: Params) {
  const { lessonId } = await params;
  const { version: versionId } = await searchParams;
  if (!versionId) notFound();

  const head = await getLessonPreviewHead(lessonId);
  if (!head || !(await canEditCourse(head.courseId))) notFound();

  const [body, writeState] = await Promise.all([getLessonPreviewBody(head, versionId), getStudioWriteState()]);
  if (!body) notFound();

  const publicPath = `/courses/${head.courseSlug}/${head.lessonSlug}`;
  const lang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);
  const hasVoiceTask = body.document.some(
    (block) => typeof block === "object" && block !== null && (block as { kind?: unknown }).kind === "task" &&
      (block as { type?: unknown }).type === "voice",
  );
  // What getVoiceTasksContext gives a visitor who isn't signed in (lib/voiceTaskContext.ts): the
  // recorder in on-device practice, with VOICE-018's sign-in invitation while the analysis is on.
  const analysis = parseVoiceAnalysisMode(process.env.VOICE_ANALYSIS_MODE) !== "off";
  const voiceTasks: VoiceTasksContext | undefined = hasVoiceTask
    ? {
        mode: "practice",
        analysis,
        lang,
        ...(analysis ? { signInNext: publicPath } : {}),
      }
    : undefined;
  // WRITE-010: what a visitor who isn't signed in gets; no read is made for one.
  const writingCheck = await getWritingCheckContext(head.lessonId, body.document, false, publicPath, lang);

  return (
    <>
      <PreviewBar
        courseId={head.courseId}
        lessonId={head.lessonId}
        versionId={versionId}
        alreadyPublished={head.publishedVersionId === versionId}
        lock={writeLockFor(writeState)}
      />
      <LessonPageClient
        header={
          <LessonBand
            courseSlug={head.courseSlug}
            courseTitle={head.courseTitle}
            title={head.title}
            description={head.description}
            position={body.position}
            estimatedMinutes={head.estimatedMinutes}
            itemCount={body.itemCount}
            account={null}
            lang={lang}
          />
        }
        backLink={<StripBackLink courseSlug={head.courseSlug} lang={lang} />}
        lang={lang}
        copy={lessonCopyPayload(lang, {
          voice: hasVoiceTask,
          writing: hasWritingTask(body.document),
          askTeacher: false,
          signedIn: false,
          whatsNext: Boolean(body.course?.whatsNextHref),
        })}
        document={body.document}
        lessonTitle={head.title}
        attemptId={crypto.randomUUID()}
        courseSlug={head.courseSlug}
        nextLesson={body.nextLesson}
        course={body.course}
        lessonVersionId=""
        isSignedIn={false}
        lessonPath=""
        previousBestPercent={null}
        voiceTasks={voiceTasks}
        writingCheck={writingCheck}
        preview
      />
    </>
  );
}
