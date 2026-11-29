"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Check, NotebookPen } from "lucide-react";
import { contentsCopy as c } from "@/lib/alliengll/contentsCopy";
import { alliengllCopy } from "@/lib/alliengll/copy";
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
  const p = alliengllCopy.player;
  const chapters = progress.chapters;
  const lessons = course && course.lessons.length > 1 ? course.lessons : null;

  return (
    <nav aria-label={c.title} data-lesson-aside className="flex flex-col gap-3 text-sm">
      {chapters.length > 0 && (
        <section aria-labelledby="contents-chapters">
          <Heading id="contents-chapters">{c.inLesson}</Heading>
          <ChapterList progress={progress} onNavigate={onNavigate} />
        </section>
      )}
      {course && lessons && (
        // docs/decisions/0268: the course folds to one row, a native <details> like ChapterSection
        // (0264): no JS of ours toggles it, nothing is stored, and no display:flex on the <details>
        // itself. Closed on load when the lesson has chapters (so the rail fits a laptop screen), open
        // when it has none. React writes `open` only when the prop changes, so a learner's toggle
        // survives re-renders. `group` is on the <details>, which carries [open], so the ▼ turns.
        <details open={chapters.length === 0} data-contents-course className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-brand [&::-webkit-details-marker]:hidden">
            <h2 className={`${HEADING_CLASS} flex-none`}>{c.course}</h2>
            <span className="min-w-0 flex-1 text-right text-xs tabular-nums text-muted-foreground">
              {p.lessonLabel} {Math.max(1, lessons.findIndex((l) => l.slug === course.lessonSlug) + 1)} {p.lessonOf} {lessons.length}
              <span className="sr-only">{c.courseToggle}</span>
            </span>
            <span
              aria-hidden="true"
              className="w-5 flex-none text-center text-xs text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
            >
              ▼
            </span>
          </summary>
          <div className="mt-1">
            <CourseList
              course={course}
              courseSlug={courseSlug}
              lessons={lessons}
              currentComplete={progress.complete}
              onNavigate={onNavigate}
            />
          </div>
        </details>
      )}
      {notebook && (
        <section aria-labelledby="contents-notebook" className="flex flex-col items-start gap-1">
          <div className="flex w-full items-center justify-between gap-2">
            <h2 id="contents-notebook" className={HEADING_CLASS}>
              {c.notebook}
            </h2>
            <Link
              href={notebook.notebookHref}
              aria-label={c.openNotebook}
              className={`${PAPER_LINK_INLINE_CLASS} inline-flex min-h-11 min-w-11 items-center justify-center px-2`}
            >
              {c.open}
            </Link>
          </div>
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
        </section>
      )}
    </nav>
  );
}

const HEADING_CLASS = "font-display text-xs font-extrabold uppercase tracking-wide text-muted-foreground";

function Heading({ id, children }: { id: string; children: string }) {
  return (
    <h2 id={id} className={`mb-2 ${HEADING_CLASS}`}>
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
            <RowLink
              href={`/courses/${courseSlug}/${lesson.slug}`}
              isCurrent={isCurrent}
              onNavigate={onNavigate}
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
            </RowLink>
          </li>
        );
      })}
    </ol>
  );
}

const ROW_CLASS =
  "flex min-h-11 items-center gap-2 rounded-lg px-2 py-1.5 outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-brand aria-[current=page]:bg-brand-subtle aria-[current=page]:text-brand-text";

/** The id on LessonBand's `<h1>` (a Server Component, so it repeats the literal), focused after the return to the top. */
const LESSON_TITLE_ID = "lesson-title";

/**
 * A lesson row. Another lesson is a `<Link>`. The current lesson is a plain `<a>` to itself whose
 * plain primary click returns to the top in place (docs/decisions/0266): a `<Link>` to the page
 * already open neither scrolls nor keeps the hash, so a learner in a chapter stayed there.
 * Ctrl/Cmd/Shift/Alt and middle clicks keep the browser's meaning.
 */
function RowLink({
  href,
  isCurrent,
  onNavigate,
  children,
}: {
  href: string;
  isCurrent: boolean;
  onNavigate?: () => void;
  children: ReactNode;
}) {
  if (!isCurrent) {
    return (
      <Link href={href} onClick={onNavigate} className={ROW_CLASS}>
        {children}
      </Link>
    );
  }
  return (
    <a
      href={href}
      aria-current="page"
      onClick={(e) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        returnToTop();
        onNavigate?.();
      }}
      className={ROW_CLASS}
    >
      {children}
    </a>
  );
}

function returnToTop() {
  if (window.location.hash) {
    // Next 16 syncs replaceState with its router; history.state carries its tree, so keep it.
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  }
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  // A keyboard user's next Tab starts at the top. Absent (Studio preview, tests): leave focus alone.
  document.getElementById(LESSON_TITLE_ID)?.focus({ preventScroll: true });
}
