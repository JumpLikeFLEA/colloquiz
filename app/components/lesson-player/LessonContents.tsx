"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Check, Pencil } from "lucide-react";
import { contentsCopy } from "@/lib/alliengll/contentsCopy";
import { alliengllCopy } from "@/lib/alliengll/copy";
import { useLessonCopy } from "./LessonCopyContext";
import { fillTemplate } from "@/lib/alliengll/fillTemplate";
import type { LessonCopy } from "./lessonCopy";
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
 * Two framed cards (docs/decisions/0270): the chapters, then the course row and the notebook under a
 * divider. No card is drawn empty.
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
  const c = useLessonCopy("contents", contentsCopy);
  const notebook = useNotebookDialog();
  const p = useLessonCopy("player", alliengllCopy.player);
  const chapters = progress.chapters;
  const lessons = course && course.lessons.length > 1 ? course.lessons : null;

  return (
    <nav aria-label={c.title} data-lesson-aside className="flex flex-col gap-4 text-sm">
      {chapters.length > 0 && (
        <section aria-labelledby="contents-chapters" className={CARD_CLASS}>
          <ChapterList progress={progress} onNavigate={onNavigate} />
        </section>
      )}
      {(lessons || notebook) && (
        <div className={CARD_CLASS}>
          {course && lessons && (
            // docs/decisions/0268: the course folds to one row, a native <details> like ChapterSection
            // (0264): no JS of ours toggles it, nothing is stored, and no display:flex on the <details>
            // itself. Closed on load when the lesson has chapters, open when it has none. React writes
            // `open` only when the prop changes, so a learner's toggle survives re-renders. `group` is
            // on the <details>, which carries [open], so the ▼ turns.
            <details open={chapters.length === 0} data-contents-course className="group">
              <summary
                className={`${HEAD_ROW_CLASS} cursor-pointer list-none rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-brand [&::-webkit-details-marker]:hidden`}
              >
                <h2 className={HEADING_CLASS}>{c.course}</h2>
                <span className={`${COUNT_CLASS} ml-auto`}>
                  {fillTemplate(p.lesson, { n: Math.max(1, lessons.findIndex((l) => l.slug === course.lessonSlug) + 1), m: lessons.length })}
                  <span className="sr-only">{c.courseToggle}</span>
                </span>
                <span
                  aria-hidden="true"
                  className="text-[0.625rem] text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
                >
                  ▼
                </span>
              </summary>
              <CourseList
                course={course}
                courseSlug={courseSlug}
                lessons={lessons}
                currentComplete={progress.complete}
                onNavigate={onNavigate}
              />
            </details>
          )}
          {lessons && notebook && <hr className="my-1 border-border" />}
          {notebook && (
            <section aria-labelledby="contents-notebook">
              <div className={HEAD_ROW_CLASS}>
                <h2 id="contents-notebook" className={HEADING_CLASS}>
                  {c.notebook}
                </h2>
                <Link
                  href={notebook.notebookHref}
                  aria-label={c.openNotebook}
                  className={`${PAPER_LINK_INLINE_CLASS} ml-auto inline-flex min-h-11 items-center decoration-1 underline-offset-2 xl:min-h-9`}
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
                className="mx-3 mt-1 mb-2 inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg border-2 border-ink bg-card px-4 text-sm font-bold outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-brand xl:h-10"
              >
                <Pencil className="size-4" aria-hidden="true" />
                {c.addPhrase}
              </button>
            </section>
          )}
        </div>
      )}
    </nav>
  );
}

/** A card: card fill, a 1px ink frame (the comic frame in dark, where --ink is near-white), no shadow. */
const CARD_CLASS = "rounded-xl border border-ink bg-card p-2 dark:border-comic-frame";

/** Heading rows and list rows share one height: 36px on the desktop rail, 44px in the phone sheet,
 *  which only opens below xl (owner, 2026-11-30). */
const HEAD_ROW_CLASS = "flex min-h-11 items-center gap-2 px-3 xl:min-h-9";

const HEADING_CLASS = "text-xs font-semibold uppercase tracking-wider text-muted-foreground";

const COUNT_CLASS = "text-xs tabular-nums text-muted-foreground";

/** A chapter or lesson row; the current one is the violet pill. The focus ring is offset onto the card
 *  so it stays visible around the pill. */
const rowClass = (isCurrent: boolean) =>
  `flex min-h-11 items-center gap-3 rounded-lg px-3 py-1 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-card xl:min-h-9 ${
    isCurrent ? "bg-brand font-semibold text-white" : "hover:bg-accent"
  }`;

/**
 * A row's status circle, 16px with a 1.5px ring. Done: the marker yellow with an ink ring and check
 * (--highlight-foreground, ink in both themes). Current, on the violet pill: a ring in the pill's text
 * colour around a yellow dot. Not started: an empty ring in the light border token.
 */
function Status({ state, label }: { state: "done" | "current" | "todo"; label?: string }) {
  return (
    <span
      className={`flex size-4 flex-none items-center justify-center rounded-full border-[1.5px] ${
        state === "done"
          ? "border-highlight-foreground bg-highlight text-highlight-foreground"
          : state === "current"
            ? "border-current"
            : "border-border"
      }`}
    >
      {state === "done" && <Check className="size-2.5" strokeWidth={4} aria-hidden="true" />}
      {state === "current" && <span className="size-1.5 rounded-full bg-highlight" />}
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
}

function ChapterList({ progress, onNavigate }: { progress: LessonProgress; onNavigate?: () => void }) {
  const c = useLessonCopy("contents", contentsCopy);
  const [current, setCurrent] = useState<string | null>(progress.chapters[0]?.id ?? null);
  const ids = progress.chapters.map((ch) => ch.id).join("|");
  // The chapter the learner just picked here, held until their own wheel, touch or key.
  const pinned = useRef<string | null>(null);

  // The row of the chapter on screen: the last summary past the line a third of the way down
  // (currentChapterId), read on mount and on every scroll, at most once a frame. Not an
  // IntersectionObserver on that line: a fragment jump is instant, so no summary is ever seen
  // crossing it and the old row stayed lit until a hand scroll. A layout effect, so the sheet's first
  // frame already lights the right row instead of the first one. Never runs on the server: both doors
  // mount this only in the browser (ContentsLoader.tsx).
  useLayoutEffect(() => {
    const summaries = ids.split("|").flatMap((id) => {
      const el = document.getElementById(chapterAnchorId(id));
      return el ? [{ id, el }] : [];
    });
    if (summaries.length === 0) return;
    const read = () => {
      if (pinned.current) return;
      const line = window.innerHeight * 0.35;
      setCurrent(currentChapterId(summaries.map((s) => ({ id: s.id, top: s.el.getBoundingClientRect().top })), line));
    };
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        read();
      });
    };
    // A click pins the picked chapter through the jump's own scroll: the last chapters can't reach
    // the line, so positions alone would light the one before. The learner's next input releases it.
    const release = () => {
      pinned.current = null;
    };
    const opts = { passive: true } as const;
    read();
    window.addEventListener("scroll", schedule, opts);
    window.addEventListener("resize", schedule, opts);
    window.addEventListener("wheel", release, opts);
    window.addEventListener("touchstart", release, opts);
    window.addEventListener("keydown", release, opts);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("wheel", release);
      window.removeEventListener("touchstart", release);
      window.removeEventListener("keydown", release);
    };
  }, [ids]);

  // The heading's total is the sum of the rows' own counts, so the two cannot disagree.
  let answered = 0;
  let total = 0;
  for (const ch of progress.chapters) {
    answered += ch.answered;
    total += ch.total;
  }

  return (
    <>
      <div className={HEAD_ROW_CLASS}>
        <h2 id="contents-chapters" className={HEADING_CLASS}>
          {c.inLesson}
        </h2>
        {total > 0 && (
          <span data-contents-total className={`${COUNT_CLASS} ml-auto`}>
            {answered}/{total}
            <span className="sr-only"> {c.answered}</span>
          </span>
        )}
      </div>
      <ol className="flex flex-col gap-0.5">
        {progress.chapters.map((ch) => {
          const isCurrent = current === ch.id;
          // docs/decisions/0297, extended by 0310 Decision 3: a chapter with steps (exercises, clips)
          // is done when every one is done; one with neither is done once the whole lesson is
          // complete, the only signal we hold that the learner went through it. A lesson with no
          // exercise and no clip is never `complete` here.
          const all = ch.total > 0 ? ch.answered === ch.total : progress.complete;
          return (
            <li key={ch.id}>
              <a
                href={`#${chapterAnchorId(ch.id)}`}
                aria-current={isCurrent ? "location" : undefined}
                onClick={() => {
                  pinned.current = ch.id;
                  setCurrent(ch.id);
                  openChaptersAround(chapterAnchorId(ch.id));
                  onNavigate?.();
                }}
                className={rowClass(isCurrent)}
              >
                <Status state={isCurrent ? "current" : all ? "done" : "todo"} label={all ? c.done : undefined} />
                <span className="min-w-0 flex-1 break-words">{ch.title || "…"}</span>
                {ch.total > 0 && (
                  <span className={isCurrent ? "text-xs tabular-nums" : COUNT_CLASS}>
                    {ch.answered}/{ch.total}
                    <span className="sr-only"> {c.answered}</span>
                  </span>
                )}
              </a>
            </li>
          );
        })}
      </ol>
    </>
  );
}

function statePill(c: LessonCopy["contents"], state: LessonState): string | undefined {
  return state === "needs_sign_in" ? c.signIn : state === "needs_entitlement" ? c.paid : state === "scheduled" ? c.scheduled : undefined;
}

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
  const c = useLessonCopy("contents", contentsCopy);
  const attempts = useCourseAttempts(course);
  return (
    <ol className="mt-0.5 flex flex-col gap-0.5">
      {lessons.map((lesson, index) => {
        const isCurrent = lesson.slug === course.lessonSlug;
        const done = (isCurrent && currentComplete) || lessonRowProgress(lesson.slug, attempts).complete;
        const pill = statePill(c, lesson.state);
        return (
          <li key={lesson.slug}>
            <RowLink
              href={`/courses/${courseSlug}/${lesson.slug}`}
              isCurrent={isCurrent}
              onNavigate={onNavigate}
            >
              <Status state={isCurrent ? "current" : done ? "done" : "todo"} label={done ? c.done : undefined} />
              <span className="min-w-0 flex-1 break-words">
                <span className="tabular-nums">{index + 1}.</span> {lesson.title}
              </span>
              {pill && (
                <span className="flex-none rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{pill}</span>
              )}
            </RowLink>
          </li>
        );
      })}
    </ol>
  );
}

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
      <Link href={href} onClick={onNavigate} className={rowClass(false)}>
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
      className={rowClass(true)}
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
