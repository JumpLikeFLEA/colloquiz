"use client";

import type { ReactNode } from "react";
import { LessonPlayer } from "@/app/components/lesson-player";
import type { PracticeRendererProps } from "@/app/components/lesson-player/LessonPlayer";
import type { NextLessonLink } from "@/lib/publicLesson";
import type { LessonCourseContext } from "@/lib/courseCompletion";
import type { VoiceTasksContext } from "@/lib/voice/taskContext";
import type { WritingTasksContext } from "@/lib/writing/state";
import type { WritingCheckContext } from "@/lib/writing/analysis/view";
import type { RecordedAttempt } from "@/lib/lessonPlayer/restore";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import type { LessonCopyPayload } from "@/app/components/lesson-player/lessonCopy";
import { ContentsRail, ContentsSheetButton } from "@/app/components/lesson-player/ContentsLoader";
import { LessonProgressStrip } from "./LessonProgressStrip";

/**
 * PLAY-020 — what page.tsx hands either lesson client. One type, so a prop
 * added here reaches LessonPageClient and SignedInLessonPageClient together.
 * `practiceRenderer` is a function prop and cannot come from the server
 * page.tsx (docs/decisions/0029 Decision 5), so it is not in this type: each
 * client imports it itself.
 */
export type LessonPageProps = {
  header: ReactNode;
  backLink: ReactNode;
  /** docs/decisions/0364 — the saved EN/RU choice, read once by the page. */
  lang: SurfaceLang;
  /** docs/decisions/0364 — the Russian strings the page can draw (`lessonCopyPayload`), or null
   * for English. The two clients put them in `LessonCopyProvider`; LessonFrame never reads them. */
  copy: LessonCopyPayload | null;
  document: unknown[];
  /** PLAY-014 */
  lessonTitle: string;
  attemptId: string;
  courseSlug: string;
  nextLesson: NextLessonLink | null;
  /** PROG-008 (docs/decisions/0209): the course, for the completion card. */
  course?: LessonCourseContext;
  lessonVersionId: string;
  isSignedIn: boolean;
  lessonPath: string;
  /** docs/decisions/0088 — the server's best score for this learner, or null. */
  previousBestPercent: number | null;
  /** PLAY-019 (docs/decisions/0210) — this version's earlier attempts (signed in). */
  earlierAttempts?: RecordedAttempt[];
  /** PLAY-027 (docs/decisions/0310) — this version's clips already listened (signed in). */
  earlierListens?: string[];
  /** VOICE-005 — set when the lesson has a voice task (docs/decisions/0111). */
  voiceTasks?: VoiceTasksContext;
  /** WRITE-002 — the ticked writing tasks' state for a signed-in learner. */
  writingTasks?: WritingTasksContext;
  /** WRITE-010 (docs/decisions/0313) — the AI check on writing tasks, while WRITING_ANALYSIS_MODE is on. */
  writingCheck?: WritingCheckContext;
  /** docs/decisions/0276 — the author's preview route only. */
  preview?: boolean;
};

/**
 * The frame both lesson clients draw: the grid-paper wrapper (`flex-1` so the
 * paper reaches the bottom of the page, 2026-10-24), the server-rendered `header` band,
 * and the player with its sticky progress strip (docs/decisions/0079 D5; the
 * wrapper is the strip's sticky containing block). The two clients differ only
 * in the `practiceRenderer` and `voiceTasks` they pass, which is why this is
 * a frame and not a third copy of the page.
 */
export function LessonFrame({
  header,
  backLink,
  stripAction,
  practiceRenderer,
  lang: _lang,
  copy: _copy,
  ...player
}: LessonPageProps & {
  practiceRenderer: (props: PracticeRendererProps) => ReactNode;
  /** PROG-022 (docs/decisions/0246): the strip's right-end node, from the signed-in client only. */
  stripAction?: ReactNode;
}) {
  const { course, courseSlug } = player;
  // docs/decisions/0265: the sidebar has something to list when the lesson has chapters or the
  // course has other lessons. A signed-in learner's rail always exists (it carries the notebook).
  const hasContents = (chapters: number) => chapters > 0 || (course?.lessons.length ?? 0) > 1;
  return (
    // `@container`: the rail's gap is computed from this full-width wrapper's width in `cqw`
    // (docs/decisions/0268), the page's width without the scrollbar, which `vw` includes.
    <div className="@container grid-paper flex-1 pb-8">
      {header}
      <LessonPlayer
        {...player}
        practiceRenderer={practiceRenderer}
        renderProgress={(progress) => (
          <LessonProgressStrip
            progress={progress}
            backLink={backLink}
            action={stripAction}
            contents={hasContents(progress.chapters.length) ? <ContentsSheetButton progress={progress} course={course} courseSlug={courseSlug} /> : undefined}
          />
        )}
        renderAside={(progress) =>
          hasContents(progress.chapters.length) || stripAction ? (
            <ContentsRail progress={progress} course={course} courseSlug={courseSlug} />
          ) : null
        }
      />
    </div>
  );
}
