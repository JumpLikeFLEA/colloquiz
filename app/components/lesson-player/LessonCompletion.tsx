import { lazy, Suspense } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowRight, Check, RotateCcw } from "lucide-react";
import { alliengllCopy } from "@/lib/alliengll/copy";
import { fillTemplate } from "@/lib/alliengll/fillTemplate";
import { formatPoints } from "@/lib/alliengll/formatPoints";
import type { LessonScoreResult } from "@/lib/items";
import { exerciseAnchorId, openChaptersAround } from "@/lib/lessonPlayer/anchors";
import type { ReviewEntry } from "@/lib/lessonPlayer/reviewEntries";
import type { SessionProgress } from "@/lib/lessonPlayer/session";
import { pluralize } from "@/lib/pluralCategory";
import type { NextLessonLink } from "@/lib/publicLesson";
import type { LessonCourseContext } from "@/lib/courseCompletion";
import { higherPercent } from "@/lib/lessonPlayer/previousBest";
import { OFFSET_CTA_CLASS, OUTLINE_CTA_CLASS } from "@/app/(english)/surfaceClasses";
import { READING_WIDTH_CLASS } from "./columnLayout";
import { useLessonCopy, useLessonLang } from "./LessonCopyContext";

// ANON-012 (docs/decisions/0139): loaded when the offer first shows, after a
// completed lesson, so its OAuth buttons and provider icons are not in a
// lesson's first load. Client-only: completion never exists on the server.
const RegistrationOffer = dynamic(() => import("./RegistrationOffer").then((m) => m.RegistrationOffer), {
  ssr: false,
});

// PROG-008 (docs/decisions/0209): the course-aware card, loaded once the
// lesson is complete (see that module for the budget it keeps). React.lazy
// rather than next/dynamic, so the fallback can be this lesson's own card.
const CourseAwareCompletion = lazy(() => import("./CourseAwareCompletion"));

/**
 * PLAY-007 — closes the loop after a lesson without ever reading as a
 * failure (docs/handoff.md's scoring principles: "nothing demotivates the
 * learner," "one attempt is sufficient," "nothing blocks progress on a wrong
 * answer"). Still rendered unconditionally after the last authored block:
 * the player is a single scrolling page with no "reached the end"
 * transition, so this footer is always there.
 *
 * docs/decisions/0079 D7 revises 0058 Decision 1. What the footer SAYS now
 * depends on `progress` (lib/lessonPlayer/session.ts's `sessionProgress`):
 * - Until every exercise has an answer: a neutral card, "N exercises
 *   left", plus the next-lesson link. It no longer says "Lesson complete"
 *   over an untouched lesson.
 * - Once every exercise is answered: a marker-yellow card in the landing's
 *   closing-CTA look (SHELL-028, docs/decisions/0166; a gradient card before
 *   that), with "Lesson complete", the score as a large display-face number,
 *   and the violet offset "Next lesson" CTA (or an outlined "Back to course"
 *   on the course's last lesson).
 * - A lesson with no exercises gets the neutral card's link only.
 *
 * The registration offer (ANON-004) now waits for ALL exercises too,
 * revising docs/decisions/0068 Decision 2. 0068 used "any item scored"
 * because no "every item attempted" signal existed. `sessionProgress` is
 * that signal, and docs/handoff.md asks for the offer "AFTER a completed
 * lesson". It renders as its own card under the score, not inside the
 * gradient. ANON-021 (docs/decisions/0326): a lesson with clips and no
 * exercises is never scored, so its completion (every clip listened) earns
 * the offer on its own. The review list ("Answer review") stays available in both
 * states, as its own card. It is the same text a wrong row's inline "Why?"
 * shows, deliberately (0058 Decision 2).
 *
 * Score and review come from the pure functions in
 * lib/lessonPlayer/session.ts; nothing here recomputes either.
 *
 * PROG-008 (docs/decisions/0209): given `course` (the public lesson page
 * only), the answered state's "Next lesson" is the first open lesson that is
 * not complete (`courseCompletionView`, PROG-003's rule), not the next one in
 * course order, and a lesson that finishes the course turns the card into
 * "Course complete" with the two course numbers, the next listed course and
 * a share link. The neutral card keeps `nextLesson` (course order): a learner
 * who has not finished this lesson is not sent back to an earlier one.
 */
export function LessonCompletion({
  score: lessonScore,
  bestPercent = null,
  progress,
  clipsLeft = 0,
  clipCount = 0,
  review,
  courseSlug,
  nextLesson,
  lessonPath = "",
  isSignedIn = true,
  course,
  preview = false,
  onRetake,
}: {
  score: LessonScoreResult;
  /** PLAY-019 (docs/decisions/0210) — the learner's best on this lesson as
   * already known (0088's figure), so the card never shows less. When it is
   * the higher one it may come from an older version, so the points line,
   * which describes `score`, is left out. */
  bestPercent?: number | null;
  /** The exercises answered, out of the lesson's exercises. */
  progress: SessionProgress;
  /** PLAY-027 (docs/decisions/0310 Decision 4) — the lesson's clips not yet
   * listened. The lesson is complete only at 0; until then the card is the
   * neutral one, which counts them ("2 exercises and 1 audio clip left"):
   * never a score card that isn't a completion (owner, PLAY-027). */
  clipsLeft?: number;
  /** ANON-021 (docs/decisions/0326) — the lesson's clips in all, listened or
   * not. An exercise-free lesson with clips is complete once they are all
   * listened, and that completion earns the registration offer. */
  clipCount?: number;
  /** PLAY-016 — wrong sub-parts with their exercise number and statement. */
  review: ReadonlyArray<ReviewEntry>;
  courseSlug: string;
  nextLesson: NextLessonLink | null;
  /** ANON-004 — the current lesson's own path (`/courses/<slug>/<slug>`), for
   * the registration offer's `emailRedirectTo`/OAuth `next=` so a same-
   * browser confirmation returns here. Defaults to "" (offer still renders,
   * just returns to "/" on confirm) for callers that don't pass it. */
  lessonPath?: string;
  /** ANON-004 — the offer only makes sense for a learner who isn't already
   * signed in. Defaults to true (no offer) so pre-ANON-004 callers — tests,
   * the demo page — see no behavior change. */
  isSignedIn?: boolean;
  /** PROG-008 — the course around this lesson; absent outside the public lesson page. */
  course?: LessonCourseContext;
  /** docs/decisions/0276 — the author's preview: the offer is drawn as a visitor sees it, but inert,
   * so a signed-in author cannot start a sign-up or an OAuth link from it. */
  preview?: boolean;
  /** PLAY-025 (docs/decisions/0298) — clears the lesson for a new attempt.
   * Absent: no "Retake lesson" (tests, callers without a player). */
  onRetake?: () => void;
}) {
  const c = useLessonCopy("completion", alliengllCopy.completion);
  const player = useLessonCopy("player", alliengllCopy.player);
  // Points and plurals follow the lesson's language (docs/decisions/0364): "1,5 из 2" in Russian.
  const lang = useLessonLang();
  const shownPercent = higherPercent(lessonScore.percent, bestPercent);
  const showPoints = lessonScore.percent !== null && lessonScore.percent === shownPercent;
  const score: LessonScoreResult =
    lessonScore.status === "scored" ? { ...lessonScore, percent: shownPercent } : lessonScore;
  // Every exercise answered AND every clip listened (0310 Decision 4).
  const complete = progress.total > 0 && progress.answered === progress.total && clipsLeft === 0;
  const remaining = progress.total - progress.answered;

  // 0143: a lesson with no exercises is complete once opened, and it is
  // open; with clips, once they are all listened (0310 Decision 4).
  const lessonDone = clipsLeft === 0 && (progress.total === 0 || (complete && score.status === "scored"));
  // ANON-021 (docs/decisions/0326): the offer follows a completed lesson that
  // left something to carry to an account: answers (a scored lesson) or, with
  // no exercises, listens (every clip heard). A theory-only lesson is complete
  // on opening and has nothing to carry, so it still gets none.
  const audioOnlyDone = progress.total === 0 && clipCount > 0 && clipsLeft === 0;
  const offerEarned = (complete && score.status === "scored") || audioOnlyDone;
  const nextHref = nextLesson ? `/courses/${courseSlug}/${nextLesson.slug}` : null;
  // A theory-only lesson that is also the course's last has nothing to say
  // here; render no empty card.
  const showNeutral = progress.total > 0 || clipsLeft > 0 || nextHref !== null;
  const left = [
    ...(remaining > 0 ? [`${remaining} ${pluralize(remaining, lang, player.exercises)}`] : []),
    ...(clipsLeft > 0 ? [`${clipsLeft} ${pluralize(clipsLeft, lang, player.clips)}`] : []),
  ];

  // The completed lesson's card. `next` undefined draws it without a CTA (the
  // fallback while the course-aware chunk loads, so the target never flips).
  const answeredCard = (next: NextLessonLink | null | undefined) =>
    score.status === "scored" ? (
      <section className="flex flex-col items-center gap-2 rounded-3xl border-2 border-ink bg-highlight px-6 py-10 text-center text-highlight-foreground shadow-offset sm:px-10">
        <h2 className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-card px-3 py-1 text-sm font-semibold text-foreground">
          <Check className="size-4" aria-hidden="true" />
          {c.title}
        </h2>
        <p className="pt-3 text-sm font-medium text-highlight-foreground/75">{c.scoreLabel}</p>
        <p className="font-display text-6xl font-extrabold tracking-tight tabular-nums">{score.percent}%</p>
        {showPoints && (
          <p className="text-sm tabular-nums text-highlight-foreground/75">
            {formatPoints(score.earned, lang)} {c.scoreOf} {formatPoints(score.possible, lang)}
          </p>
        )}
        {next === undefined ? null : next ? (
          <Link href={`/courses/${courseSlug}/${next.slug}`} className={`${OFFSET_CTA_CLASS} mt-5 max-w-full text-sm`}>
            <span className="min-w-0 text-balance">
              {c.nextLesson}: {next.title}
            </span>
            <ArrowRight className="size-4 flex-none transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
          </Link>
        ) : (
          courseSlug && (
            <Link href={`/courses/${courseSlug}`} className={`${OUTLINE_CTA_CLASS} mt-5`}>
              {player.backToCourse}
            </Link>
          )
        )}
      </section>
    ) : null;

  const neutralCard = showNeutral && (
      <section className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-ink/40 bg-card px-6 py-8 text-center">
        {left.length > 0 && (
          <>
            <h2 className="text-lg font-semibold text-foreground">
              {fillTemplate(c.remaining, { items: left.join(` ${c.remainingAnd} `) })}
            </h2>
            <p className="max-w-sm text-sm text-muted-foreground">
              {clipsLeft === 0 ? c.remainingBody : c.remainingClipsBody}
            </p>
          </>
        )}
        {nextHref && nextLesson && (
          <Link
            href={nextHref}
            className="group inline-flex min-h-11 max-w-full items-center gap-2 rounded-xl bg-brand-subtle px-4 py-2.5 text-sm font-medium text-brand-text outline-none transition-colors hover:bg-brand-subtle-hover focus-visible:ring-2 focus-visible:ring-brand"
          >
            <span className="min-w-0 text-balance">
              {c.nextLesson}: {nextLesson.title}
            </span>
            <ArrowRight className="size-4 flex-none transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
          </Link>
        )}
      </section>
  );

  const top =
    course && lessonDone ? (
      <Suspense fallback={complete ? answeredCard(undefined) : neutralCard}>
        <CourseAwareCompletion
          course={course}
          courseSlug={courseSlug}
          lessonScore={complete && score.status === "scored" ? score : null}
          renderLesson={(next) => (complete ? answeredCard(next) : neutralCard)}
        />
      </Suspense>
    ) : complete && score.status === "scored" ? (
      answeredCard(nextLesson)
    ) : (
      neutralCard
    );

  return (
    <div className={`${READING_WIDTH_CLASS} flex flex-col gap-4`}>
      {top}

      {complete && score.status === "scored" && onRetake && (
        <button
          type="button"
          onClick={onRetake}
          className={`${OUTLINE_CTA_CLASS} cursor-pointer self-center`}
        >
          <RotateCcw className="size-4" aria-hidden="true" />
          {player.retakeLesson}
        </button>
      )}

      {offerEarned && !isSignedIn &&
        (preview ? (
          <div inert data-preview-inert>
            <RegistrationOffer lessonPath={lessonPath} />
          </div>
        ) : (
          <RegistrationOffer lessonPath={lessonPath} />
        ))}

      {review.length > 0 && (
        <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold text-foreground">{c.reviewTitle}</h3>
          <ul className="flex flex-col gap-2">
            {review.map((entry) => (
              <li key={entry.key} className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
                <a
                  href={`#${exerciseAnchorId(entry.blockId)}`}
                  onClick={() => openChaptersAround(exerciseAnchorId(entry.blockId))}
                  className="flex min-w-0 items-baseline gap-2 rounded text-xs outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <span className="flex-none font-semibold text-foreground">
                    {c.reviewExercise} {entry.exerciseNumber}
                    {entry.subPart !== null && ` · ${entry.subPart}`}
                  </span>
                  <span className="min-w-0 truncate">{entry.context}</span>
                </a>
                <p className="pt-1">{entry.explanation}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

