import { PlainImage } from "@/app/components/PlainImage";
import Link from "next/link";
import { ArrowRight, BookOpen } from "lucide-react";
import type { CatalogueCourse } from "@/lib/courseCatalogue";
import { pluralize } from "@/lib/pluralCategory";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { cardTopics, type CatalogueTopic } from "@/lib/catalogueFilter";
import { catalogueCopy } from "./courses/catalogueCopy";

/**
 * SHELL-010 — one catalogue card: cover, level, title, summary
 * (docs/handoff.md, "Catalogue shape"), plus a size line — "5 lessons ·
 * ~60 min" — added by docs/decisions/0078, superseding 0070's
 * cover/title/description-only scope. The counts come from
 * lib/catalogueSummary.ts (published, non-archived lessons only); minutes
 * are omitted when any lesson has no estimate. Still no free/paid badge:
 * that is entitlement display, which is a separate decision.
 *
 * Wide card (2026-11-28, docs/ui-decisions.md): the catalogue is one column
 * below `lg` and two from `lg`,
 * so the card spans its column. Below `sm` and from `lg` it stacks, cover on top;
 * from `sm` to `lg` the cover sits on the left and the text beside it. The cover is
 * always 16:9, the shape every cover is framed to at upload
 * (lib/courseCover.ts), so it is never cropped, and the summary is shown in
 * full (it is at most 200 characters; the `sm` clamp is only a safety net).
 * This replaced the 80px square cover beside the text on a phone and the
 * three-column grid of ~315px cards (then ~486px at `lg`). On /courses the grid is three
 * columns again from `lg` (owner, 2026-12-06: the two-column cards read too large), with
 * `compact` type so the summary still fits uncut: `text-sm` at every width, clamped at seven lines
 * from `sm`, which the 200-character cap needs at ~285-317px (measured, docs/ui-decisions.md).
 *
 * A course with no cover gets a tile showing its level (0078) instead of the
 * grey "no cover" caption, which read as a broken image in a grid of real
 * covers; since SHELL-027 (docs/decisions/0165) it is a grid-paper tile with
 * the level in the display face, not a gradient. The card has the Alina Cher
 * ink outline and offset shadow; hover lifts it, slowly zooms the cover and
 * nudges the "Open course" arrow, all dropped under prefers-reduced-motion.
 */
export function CourseCard({
  course,
  lang,
  topics = [],
  selectedTopics = [],
  compact = false,
}: {
  course: CatalogueCourse;
  lang: SurfaceLang;
  /** The active topics, for the labels (SHELL-041). */
  topics?: CatalogueTopic[];
  selectedTopics?: string[];
  /** The /courses card (2026-12-06): from `lg` the three-column card's tighter padding and type,
   * and from `sm` a `text-sm` summary clamped at seven lines. The landing's dino stage leaves it off. */
  compact?: boolean;
}) {
  const t = catalogueCopy[lang];
  const courseTopics = cardTopics(course.topics, topics, selectedTopics);
  const meta =
    course.lessonCount > 0
      ? `${course.lessonCount} ${pluralize(course.lessonCount, lang, t.lessons)}${
          course.totalMinutes !== null ? ` · ~${course.totalMinutes} ${t.minutes}` : ""
        }`
      : null;

  return (
    <Link
      href={`/courses/${course.slug}`}
      className={`group flex flex-col gap-4 rounded-2xl border-2 border-ink bg-card p-3 shadow-offset outline-none transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[6px_6px_0_0_var(--offset-shadow)] focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-paper motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:flex-row sm:gap-5 sm:p-4 lg:flex-col ${compact ? "lg:gap-3 lg:p-3" : "lg:gap-4"}`}
    >
      <div className="relative aspect-video w-full flex-none overflow-hidden rounded-xl border-2 border-ink bg-muted sm:w-2/5 sm:self-start lg:w-full">
        {course.coverImageUrl ? (
          <PlainImage
            src={course.coverImageUrl}
            alt=""
            fill
            className="object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
            sizes={compact ? "(min-width: 1024px) 310px, (min-width: 640px) 40vw, 100vw" : "(min-width: 1024px) 470px, (min-width: 640px) 40vw, 100vw"}
          />
        ) : (
          <div className="grid-paper relative flex h-full items-center justify-center overflow-hidden bg-brand-subtle">
            <span className="relative font-display text-5xl font-extrabold tracking-tight text-brand-text">
              {course.level}
            </span>
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2 px-1 pb-1 sm:px-0 sm:py-1 lg:px-1 lg:pt-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex w-fit items-center rounded-full bg-highlight px-2.5 py-0.5 text-xs font-semibold text-highlight-foreground">
            {course.level}
          </span>
          {course.price && (
            <span className="inline-flex w-fit items-center rounded-full border-2 border-ink bg-card px-2.5 py-px text-xs font-semibold text-foreground">
              {course.price === "free" ? t.filters.free : t.filters.paid}
            </span>
          )}
        </div>
        <h3 className={`break-words font-display text-lg font-extrabold leading-snug tracking-tight text-foreground sm:text-xl${compact ? " lg:text-lg" : ""}`}>
          {course.title}
        </h3>
        {course.subtitle && (
          <p
            className={`break-words text-sm text-muted-foreground ${
              compact ? "sm:line-clamp-7" : "sm:line-clamp-4 sm:text-base"
            }`}
          >{course.subtitle}</p>
        )}
        {courseTopics.length > 0 && (
          <ul className="mt-auto flex flex-wrap gap-1.5 pt-2">
            {courseTopics.map((tp) => (
              <li
                key={tp.code}
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  selectedTopics.includes(tp.code) ? "bg-brand-subtle text-brand-text" : "bg-muted text-muted-foreground"
                }`}
              >
                {lang === "ru" ? tp.labelRu : tp.labelEn}
              </li>
            ))}
          </ul>
        )}
        <div className={`${courseTopics.length > 0 ? "" : "mt-auto "}flex flex-wrap items-center justify-between gap-x-4 gap-y-1 pt-2`}>
          {meta && (
            <p className={`flex items-center gap-1.5 text-sm font-medium text-muted-foreground${compact ? " lg:text-xs" : ""}`}>
              <BookOpen className="size-4 shrink-0" aria-hidden="true" />
              {meta}
            </p>
          )}
          <span
            className={`ml-auto inline-flex items-center gap-1 font-semibold text-brand-text${compact ? " lg:text-sm" : ""}`}
            aria-hidden="true"
          >
            {t.openCourse}
            <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0" />
          </span>
        </div>
      </div>
    </Link>
  );
}
