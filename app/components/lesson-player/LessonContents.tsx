"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, NotebookPen } from "lucide-react";
import { contentsCopy as c } from "@/lib/alliengll/contentsCopy";
import { lessonRowProgress, type LessonState } from "@/lib/coursePageProgress";
import type { LessonCourseContext } from "@/lib/courseCompletion";
import { chapterAnchorId, openChaptersAround } from "@/lib/lessonPlayer/anchors";
import { currentChapterId } from "@/lib/lessonPlayer/contents";
import { PAPER_LINK_INLINE_CLASS } from "@/app/(english)/surfaceClasses";
import type { LessonProgress } from "./LessonPlayer";
import { useNotebookDialog } from "./NotebookDialogContext";
import { useCourseAttempts } from "./useCourseAttempts";

/**
 * The lesson sidebar's body (docs/decisions/0265): this lesson's chapters, the course's lessons and,
 * for a signed-in learner, the notebook. One lazy chunk shared by the desktop rail and the phone
 * sheet; the anonymous first load gets only their loaders (ContentsLoader.tsx).
 *
 * `data-lesson-aside` keeps a text selection in here from raising the Save chip
 * (app/(english)/.../lessonSelection.ts). No lock icons and no forced order: every lesson is a
 * link, and the ones a visitor cannot open yet say why in a pill, as the course page's rows do.
 */
export default function LessonContents({
  progress,
  course,
  courseSlug,
  onNavigate,
}: {
  progress: LessonProgress;
  course?: LessonCourseContext;
  courseSlug: string;
  /** The sheet closes itself when a link is followed. */
  onNavigate?: () => void;
}) {
  const notebook = useNotebookDialog();
  const chapters = progress.chapters;
  const lessons = course && course.lessons.length > 1 ? course.lessons : null;

  return (
    <nav aria-label={c.title} data-lesson-aside className="flex flex-col gap-5 text-sm">
      {chapters.length > 0 && (
        <section aria-labelledby="contents-chapters">
          <Heading id="contents-chapters">{c.inLesson}</Heading>
          <ChapterList progress={progress} onNavigate={onNavigate} />
        </section>
      )}
      {course && lessons && (
        <section aria-labelledby="contents-course">
          <Heading id="contents-course">{c.course}</Heading>
          <CourseList
            course={course}
            courseSlug={courseSlug}
            lessons={lessons}
            currentComplete={progress.complete}
            onNavigate={onNavigate}
          />
        </section>
      )}
      {notebook && (
        <section aria-labelledby="contents-notebook" className="flex flex-col items-start gap-2">
          <Heading id="contents-notebook">{c.notebook}</Heading>
          <p className="text-muted-foreground">{c.notebookLead}</p>
          <button
            type="button"
            onClick={(e) => {
              onNavigate?.();
              notebook.openAdd(e.currentTarget);
            }}
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border-2 border-ink bg-card px-3 text-sm font-semibold outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-brand"
          >
            <NotebookPen className="size-4" aria-hidden="true" />
            {c.addPhrase}
          </button>
          <Link href={notebook.notebookHref} className={`${PAPER_LINK_INLINE_CLASS} inline-flex min-h-11 items-center`}>
            {c.openNotebook}
          </Link>
        </section>
      )}
    </nav>
  );
}

function Heading({ id, children }: { id: string; children: string }) {
  return (
    <h2 id={id} className="mb-2 font-display text-xs font-extrabold uppercase tracking-wide text-muted-foreground">
      {children}
    </h2>
  );
}

function ChapterList({ progress, onNavigate }: { progress: LessonProgress; onNavigate?: () => void }) {
  const [current, setCurrent] = useState<string | null>(progress.chapters[0]?.id ?? null);
  const ids = progress.chapters.map((ch) => ch.id).join("|");

  // The row of the chapter on screen. An observer on each summary only says WHEN a summary crossed
  // the line a third of the way down; which chapter is current is then read from their positions
  // (currentChapterId), so a fast scroll that skips events still lands right.
  useEffect(() => {
    const summaries = ids.split("|").flatMap((id) => {
      const el = document.getElementById(chapterAnchorId(id));
      return el ? [{ id, el }] : [];
    });
    if (summaries.length === 0 || typeof IntersectionObserver === "undefined") return;
    const read = () => {
      const line = window.innerHeight * 0.35;
      setCurrent(currentChapterId(summaries.map((s) => ({ id: s.id, top: s.el.getBoundingClientRect().top })), line));
    };
    const observer = new IntersectionObserver(read, { rootMargin: "-35% 0px -65% 0px" });
    summaries.forEach((s) => observer.observe(s.el));
    return () => observer.disconnect();
  }, [ids]);

  return (
    <ol className="flex flex-col gap-0.5">
      {progress.chapters.map((ch) => {
        const all = ch.total > 0 && ch.answered === ch.total;
        return (
          <li key={ch.id}>
            <a
              href={`#${chapterAnchorId(ch.id)}`}
              aria-current={current === ch.id ? "location" : undefined}
              onClick={() => {
                openChaptersAround(chapterAnchorId(ch.id));
                onNavigate?.();
              }}
              className="flex min-h-11 items-center gap-2 rounded-lg px-2 py-1.5 outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-brand aria-[current=location]:bg-brand-subtle aria-[current=location]:text-brand-text"
            >
              <span className="min-w-0 flex-1 break-words">{ch.title || "…"}</span>
              {all ? (
                <span className="inline-flex flex-none items-center text-success">
                  <Check className="size-4" aria-hidden="true" />
                  <span className="sr-only">{c.allAnswered}</span>
                </span>
              ) : ch.total > 0 ? (
                <span className="flex-none text-xs tabular-nums text-muted-foreground">
                  {ch.answered}/{ch.total}
                  <span className="sr-only"> {c.answered}</span>
                </span>
              ) : null}
            </a>
          </li>
        );
      })}
    </ol>
  );
}

const STATE_PILL: Partial<Record<LessonState, string>> = {
  needs_sign_in: c.signIn,
  needs_entitlement: c.paid,
  scheduled: c.scheduled,
};

function CourseList({
  course,
  courseSlug,
  lessons,
  currentComplete,
  onNavigate,
}: {
  course: LessonCourseContext;
  courseSlug: string;
  lessons: LessonCourseContext["lessons"];
  /** This lesson's completion as the player counts it, live; the course summary lags a visit. */
  currentComplete: boolean;
  onNavigate?: () => void;
}) {
  const attempts = useCourseAttempts(course);
  return (
    <ol className="flex flex-col gap-0.5">
      {lessons.map((lesson, index) => {
        const isCurrent = lesson.slug === course.lessonSlug;
        const done = (isCurrent && currentComplete) || lessonRowProgress(lesson.slug, attempts).complete;
        const pill = STATE_PILL[lesson.state];
        return (
          <li key={lesson.slug}>
            <Link
              href={`/courses/${courseSlug}/${lesson.slug}`}
              aria-current={isCurrent ? "page" : undefined}
              onClick={onNavigate}
              className="flex min-h-11 items-center gap-2 rounded-lg px-2 py-1.5 outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-brand aria-[current=page]:bg-brand-subtle aria-[current=page]:text-brand-text"
            >
              <span className="w-5 flex-none text-xs tabular-nums text-muted-foreground">{index + 1}</span>
              <span className="min-w-0 flex-1 break-words">{lesson.title}</span>
              {pill && (
                <span className="flex-none rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{pill}</span>
              )}
              {done && (
                <span className="inline-flex flex-none items-center text-success">
                  <Check className="size-4" aria-hidden="true" />
                  <span className="sr-only">{c.done}</span>
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
