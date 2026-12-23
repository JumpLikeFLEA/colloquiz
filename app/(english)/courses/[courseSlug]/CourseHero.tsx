import type { ReactNode } from "react";
import { PlainImage } from "@/app/components/PlainImage";
import Link from "next/link";
import { ArrowRight, BookOpen, Clock, Gift, ListChecks, Trophy } from "lucide-react";
import { ShareLinkButton } from "@/app/components/ShareLinkButton";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import type { CefrLevel } from "@/lib/courseLevels";
import type { CourseProgress, CourseTotals } from "@/lib/coursePageProgress";
import { pluralize } from "@/lib/pluralCategory";
// Direct path, not the lesson-player barrel (docs/decisions/0059).
import { LESSON_HEADER_COLUMN_CLASS } from "@/app/components/lesson-player/columnLayout";
import { BandTopBar } from "../../BandTopBar";
import { LanguageToggle } from "../../LanguageToggle";
import {
  HERO_ENTER_CLASS,
  OFFSET_CTA_CLASS,
  OUTLINE_CTA_CLASS,
  PAPER_PILL_CLASS,
  PAPER_PILL_HIGHLIGHT_CLASS,
} from "../../surfaceClasses";
import { AnonymousFinished } from "./AnonymousProgress";
import { courseCopy } from "./courseCopy";

/**
 * The course page's hero (docs/decisions/0079 D1–D3), on the Alina Cher grid
 * paper since SHELL-028 (docs/decisions/0166), in the landing's vocabulary
 * (0165): ink outlines, the offset shadow, a yellow level pill, the display
 * face for the title and the violet offset button. `BandTopBar`, then the text column on
 * the left (level and "whole course is free" pills, title, lead, a size
 * line, the two progress numbers once anything is attempted, the violet
 * CTA) and the cover on the right at `lg`. On a phone the cover moves above
 * the text, the way the catalogue card that led here shows it.
 *
 * A course with no cover gets a grid-paper level tile at `lg` only, the one
 * `CourseCard` shows. On a phone the level pill already says the same thing,
 * so a tile there would only push the lesson list further down.
 *
 * Progress (D2) is TWO numbers, never blended (docs/handoff.md, "Scoring
 * and progress"), and only rendered once something is attempted: "0 из 8"
 * told every anonymous visitor nothing, on every visit.
 *
 * The top bar carries the EN/RU toggle shared with the landing page
 * (docs/decisions/0080); every string here comes from `courseCopy[lang]`.
 * `account` is the signed-in learner's `AccountPill` (SHELL-040,
 * docs/decisions/0252), null for a signed-out visitor.
 */
/** PROG-008's finished state; PROG-028 adds the What's next page, which replaces "Next course" when set. */
type CourseFinish = {
  courseSlug: string;
  nextCourse: { slug: string; title: string } | null;
  whatsNextHref?: string | null;
};

export function CourseHero({
  lang,
  title,
  level,
  lead,
  authorName,
  coverImageUrl,
  totals,
  progress,
  cta,
  ctaSlot,
  buy = null,
  account,
  completed = null,
  anonymousFinish = null,
}: {
  lang: SurfaceLang;
  title: string;
  level: CefrLevel;
  lead: string | null;
  /** TCH-011: a non-house teacher's public name; null (house, no author) shows nothing. */
  authorName: string | null;
  coverImageUrl: string | null;
  totals: CourseTotals;
  progress: CourseProgress;
  cta: { href: string; label: string } | null;
  /** PROG-003: replaces the CTA link for an anonymous visitor (client, local stores). */
  ctaSlot?: ReactNode;
  /** PAY-006 (docs/decisions/0317): the checkout page, on its own row under the CTA, its label carrying the price. */
  buy?: { href: string; label: string } | null;
  account: ReactNode;
  /** PROG-008 (docs/decisions/0209): set once a signed-in learner has completed
   * every lesson. Adds the "Course complete" pill, the next listed course and
   * a share link; the two progress numbers above already say N of N. */
  completed?: CourseFinish | null;
  /** PROG-010 (docs/decisions/0215): the same finished state for an anonymous
   * visitor on a fully open course. Its space is reserved in the server HTML
   * and shown after hydration by `AnonymousFinished`. */
  anonymousFinish?: CourseFinish | null;
}) {
  const c = courseCopy[lang];
  const finish = completed ?? anonymousFinish;
  // PROG-028 (docs/decisions/0354 Decision 2): "What's next?" for a course the spec lists.
  const next = finish?.whatsNextHref
    ? { href: finish.whatsNextHref, label: c.whatsNext }
    : finish?.nextCourse
      ? { href: `/courses/${finish.nextCourse.slug}`, label: `${c.nextCourse}: ${finish.nextCourse.title}` }
      : null;

  const completePill = (
    <span className={PAPER_PILL_CLASS}>
      <Trophy className="size-3.5" aria-hidden="true" />
      {c.courseComplete}
    </span>
  );

  const finishRow = finish && (
    <>
      {next && (
        <Link href={next.href} className={`${OUTLINE_CTA_CLASS} max-w-full`}>
          {/* Wraps instead of truncating: a nowrap label's width became the
              hero column's minimum and pushed it to 372px at 360 (RU). */}
          <span className="min-w-0 break-words text-balance">{next.label}</span>
          <ArrowRight className="size-4 flex-none" aria-hidden="true" />
        </Link>
      )}
      <ShareLinkButton
        path={`/completed/${finish.courseSlug}`}
        title={title}
        text={c.shareText}
        label={c.share}
        copiedLabel={c.shareCopied}
        className={OUTLINE_CTA_CLASS}
      />
    </>
  );
  const finishRowClass = `${HERO_ENTER_CLASS} delay-300 flex max-w-full flex-wrap items-center gap-3`;

  return (
    <section>
      <div className={`${LESSON_HEADER_COLUMN_CLASS} relative flex flex-col gap-8 pb-12 pt-5 sm:pb-16 lg:gap-12 lg:pb-20 lg:pt-6`}>
        <BandTopBar
          back={{ href: "/courses", label: c.backToCatalogue }}
          toggle={<LanguageToggle lang={lang} label={c.languageGroupLabel} />}
          account={account}
         
        />

        <div className="grid items-center gap-8 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
          {/* min-w-0: a grid item's min width is its content's, so without it the
              phone column grew to the Continue label's full width and the label
              never truncated (PROG-027, docs/decisions/0330). */}
          <div className="flex min-w-0 flex-col items-start gap-5">
            <div className={`${HERO_ENTER_CLASS} flex flex-wrap items-center gap-2`}>
              <span className={PAPER_PILL_HIGHLIGHT_CLASS}>{level}</span>
              {completed ? (
                completePill
              ) : (
                anonymousFinish && (
                  <AnonymousFinished className="contents">{completePill}</AnonymousFinished>
                )
              )}
              {totals.allFree && (
                <span className={PAPER_PILL_CLASS}>
                  <Gift className="size-3.5" aria-hidden="true" />
                  {c.allFree}
                </span>
              )}
            </div>
            <h1
              className={`${HERO_ENTER_CLASS} delay-75 text-balance font-display text-3xl font-extrabold leading-tight tracking-tight text-foreground sm:text-4xl lg:text-[2.5rem]`}
            >
              {title}
            </h1>
            {authorName && (
              <p className={`${HERO_ENTER_CLASS} delay-100 max-w-xl break-words text-sm font-medium text-foreground`}>
                {c.byAuthor} {authorName}
              </p>
            )}
            {lead && (
              <p className={`${HERO_ENTER_CLASS} delay-150 max-w-xl whitespace-pre-line text-base text-muted-foreground sm:text-lg`}>
                {lead}
              </p>
            )}
            {totals.lessonCount > 0 && (
              <ul className={`${HERO_ENTER_CLASS} delay-200 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground`}>
                <li className="inline-flex items-center gap-1.5">
                  <BookOpen className="size-4" aria-hidden="true" />
                  {totals.lessonCount} {pluralize(totals.lessonCount, lang, c.lessons)}
                </li>
                {totals.totalMinutes !== null && (
                  <li className="inline-flex items-center gap-1.5">
                    <Clock className="size-4" aria-hidden="true" />~{totals.totalMinutes} {c.minutesLabel}
                  </li>
                )}
                {totals.exerciseCount > 0 && (
                  <li className="inline-flex items-center gap-1.5">
                    <ListChecks className="size-4" aria-hidden="true" />
                    {totals.exerciseCount} {pluralize(totals.exerciseCount, lang, c.exercises)}
                  </li>
                )}
              </ul>
            )}
            {progress.attempted > 0 && (
              <dl className={`${HERO_ENTER_CLASS} delay-200 grid w-full max-w-sm grid-cols-2 gap-3`}>
                <div className="flex flex-col-reverse gap-0.5 rounded-xl border-2 border-ink bg-card px-4 py-3">
                  <dt className="text-xs text-muted-foreground">{c.progressAttempted}</dt>
                  <dd className="font-display text-xl font-extrabold text-foreground">
                    {progress.attempted} {c.progressOf} {progress.total}
                  </dd>
                </div>
                {progress.averagePercent !== null && (
                  <div className="flex flex-col-reverse gap-0.5 rounded-xl border-2 border-ink bg-card px-4 py-3">
                    <dt className="text-xs text-muted-foreground">{c.progressAverage}</dt>
                    <dd className="font-display text-xl font-extrabold text-foreground">{progress.averagePercent}%</dd>
                  </div>
                )}
              </dl>
            )}
            <div className={`${HERO_ENTER_CLASS} delay-300 max-w-full pt-1`}>
              {ctaSlot ? (
                ctaSlot
              ) : cta ? (
                <Link href={cta.href} className={`${OFFSET_CTA_CLASS} max-w-full`}>
                  <span className="truncate">{cta.label}</span>
                  <ArrowRight
                    className="size-4 flex-none transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                    aria-hidden="true"
                  />
                </Link>
              ) : (
                totals.lessonCount > 0 && !buy && <p className="text-sm text-muted-foreground">{c.noFreeLesson}</p>
              )}
            </div>
            {buy && (
              // Its own row under the CTA, so the CTA's own layout (and the anonymous
              // slot's) is untouched. Wraps rather than truncates: the price must stay
              // readable at 360.
              <div className={`${HERO_ENTER_CLASS} delay-300 max-w-full`}>
                <Link href={buy.href} className={`${OUTLINE_CTA_CLASS} max-w-full`} data-testid="course-buy">
                  <span className="min-w-0 break-words text-balance">{buy.label}</span>
                </Link>
              </div>
            )}
            {completed ? (
              <div className={finishRowClass}>{finishRow}</div>
            ) : (
              anonymousFinish && <AnonymousFinished className={finishRowClass}>{finishRow}</AnonymousFinished>
            )}
          </div>

          {coverImageUrl ? (
            <div className="relative order-first aspect-video w-full overflow-hidden rounded-2xl border-2 border-ink bg-muted shadow-offset animate-in fade-in zoom-in-95 duration-700 delay-150 fill-mode-both motion-reduce:animate-none lg:order-none lg:rotate-1">
              <PlainImage
                src={coverImageUrl}
                alt=""
                fill
                preload
                className="object-cover"
                sizes="(min-width: 1024px) 440px, (min-width: 576px) 544px, 100vw"
              />
            </div>
          ) : (
            <div
              aria-hidden="true"
              className="grid-paper relative hidden aspect-video w-full items-center justify-center overflow-hidden rounded-2xl border-2 border-ink bg-brand-subtle shadow-offset animate-in fade-in zoom-in-95 duration-700 delay-150 fill-mode-both motion-reduce:animate-none lg:flex lg:rotate-1"
            >
              <span className="relative font-display text-8xl font-extrabold tracking-tight text-brand-text">{level}</span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
