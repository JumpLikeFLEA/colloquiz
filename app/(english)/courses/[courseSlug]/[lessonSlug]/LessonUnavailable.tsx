import type { ReactNode } from "react";
import Link from "next/link";
import { alliengllCopy } from "@/lib/alliengll/copy";
import { copyRu } from "@/lib/alliengll/copyRu";
import { templateParts } from "@/lib/alliengll/templateParts";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import type { TheoryBlock } from "@/lib/lessons";
import type { NextLessonLink } from "@/lib/publicLesson";
// Direct paths, not the lesson-player barrel (docs/decisions/0059).
import {
  HEADING_WIDTH_CLASS,
  LESSON_READING_FRAME_CLASS,
  READING_WIDTH_CLASS,
} from "@/app/components/lesson-player/columnLayout";
import { LocalDateTime } from "../../../LocalDateTime";
import { TeaserBlock } from "./TeaserBlock";
import { ImageCarouselView } from "@/app/components/lesson-player/blocks/ImageCarousel";
import { groupImageRuns } from "@/lib/lessonPlayer/imageRuns";
import { SUBMIT_BUTTON_CLASS } from "@/app/components/lesson-player/practice/practiceClasses";
import { notAvailableCopy, paidCopy, scheduledCopy, signInCopy } from "./signInCopy";

export type LessonUnavailableAccess =
  | { access: "needs_entitlement"; howToJoinUrl?: string | null }
  | { access: "scheduled"; opensAt: string }
  | { access: "needs_sign_in"; teaser: TheoryBlock[]; openLesson: NextLessonLink | null };

const BACK_BUTTON_CLASS =
  "inline-flex min-h-11 items-center rounded-xl bg-brand-subtle px-4 py-2.5 text-sm font-medium text-brand-text outline-none transition-colors hover:bg-brand-subtle-hover focus-visible:ring-2 focus-visible:ring-brand";

/**
 * The lesson page's denied state (docs/decisions/0079 D8): the same
 * `LessonBand` as a playable lesson, then what the caller still needs.
 *
 * - `needs_entitlement`: one card with the existing copy and a way back to
 *   the course. PAY-001 (docs/decisions/0136): when the author set a "how to
 *   get access" link it is the primary action (a plain external link, new
 *   tab); without one the card is unchanged. No lock icon. PAY-006 (0317): with
 *   `buyHref` (an active offer, payments on) "Buy the course" is the primary
 *   action and the author's link drops to the secondary style.
 * - `needs_sign_in` (ANON-011, docs/decisions/0104): the lesson's leading
 *   theory as `lesson_teaser` (055) cut it, then a card asking for sign-in
 *   that links to `/login?next=<this lesson>` (ANON-016 returns the learner
 *   here), and, when the course has one, a link to a lesson open to this
 *   caller (0094 Decision 2). The teaser is rendered by `TeaserBlock`, over
 *   the player's own block views (see that module for `video`).
 * - `scheduled` (COH-004, docs/decisions/0108): a cohort lesson the learner
 *   is enrolled for, whose week hasn't opened. The same card as
 *   `needs_entitlement`, saying when it opens, in the viewer's local time.
 *
 * Its own module since AUTH-009 so the course editor's "Visitor view"
 * renders this exact component rather than a look-alike. `access` is also
 * written to `data-access`, so a fetched page says which state SQL returned.
 *
 * Renders a <div>, not <main>: the lesson page wraps it in its <main>, and
 * so does the Visitor view (AUTH-029, docs/decisions/0324), now on this
 * surface at /preview/lessons/<id>/visitor. No
 * min-h-svh (the root layout's full-height wrapper sizes the page,
 * docs/ui-decisions.md 2026-09-28). Every string is in `lang`, the saved
 * choice the page read (docs/decisions/0364); the band carries the switch.
 * A Server Component, and so is
 * everything it renders except `next/link` and `next/image`, which the
 * route already ships.
 */
export function LessonUnavailable({
  band,
  courseSlug,
  lessonPath,
  state,
  buyHref = null,
  lang,
}: {
  band: ReactNode;
  courseSlug: string;
  /** This lesson's public path, the sign-in `next`. */
  lessonPath: string;
  state: LessonUnavailableAccess;
  /** PAY-006 (docs/decisions/0317): the checkout (or the sign-in before it) on a paid lesson
   * whose course is on sale in the app; null leaves the PAY-001 card as it was. */
  buyHref?: string | null;
  lang: SurfaceLang;
}) {
  const chrome = lang === "ru" ? copyRu : alliengllCopy;
  const back = chrome.player.backToCourse;
  const signIn = signInCopy[lang];
  const scheduled = scheduledCopy[lang];
  const paid = paidCopy[lang];
  return (
    <div className="grid-paper" data-access={state.access}>
      {band}
      {state.access === "scheduled" ? (
        <div className={`${LESSON_READING_FRAME_CLASS} py-10 sm:py-12`}>
          <section className="flex flex-col items-center gap-4 rounded-2xl border-2 border-ink bg-card px-6 py-10 text-center shadow-offset">
            <h2 className="text-lg font-semibold text-foreground">{scheduled.title}</h2>
            <p className="max-w-sm text-base text-muted-foreground">
              {templateParts(scheduled.opensOn).map((part, i) =>
                "text" in part ? part.text : <LocalDateTime key={i} iso={state.opensAt} locale={lang === "ru" ? "ru-RU" : "en-GB"} />,
              )}
            </p>
            <Link href={`/courses/${courseSlug}`} className={BACK_BUTTON_CLASS}>
              {back}
            </Link>
          </section>
        </div>
      ) : state.access === "needs_entitlement" ? (
        <div className={`${LESSON_READING_FRAME_CLASS} py-10 sm:py-12`}>
          <section className="flex flex-col items-center gap-4 rounded-2xl border-2 border-ink bg-card px-6 py-10 text-center shadow-offset">
            <p className="max-w-sm text-base font-medium text-foreground">{notAvailableCopy[lang].body}</p>
            {buyHref && (
              <Link href={buyHref} className={SUBMIT_BUTTON_CLASS} data-testid="lesson-buy">
                {paid.buyCourse}
              </Link>
            )}
            {state.howToJoinUrl && (
              <a
                href={state.howToJoinUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={buyHref ? BACK_BUTTON_CLASS : SUBMIT_BUTTON_CLASS}
              >
                {paid.getAccess}
              </a>
            )}
            <Link href={`/courses/${courseSlug}`} className={BACK_BUTTON_CLASS}>
              {back}
            </Link>
          </section>
        </div>
      ) : (
        <div className={`${LESSON_READING_FRAME_CLASS} flex flex-col gap-4 py-10 lg:gap-6 sm:py-12`}>
          {state.teaser.length > 0 && (
            <div className="flex flex-col gap-4 lg:gap-6" data-testid="lesson-teaser">
              {groupImageRuns(state.teaser).map((entry) =>
                // docs/decisions/0260: adjacent images are one carousel, here
                // without arrows (no client entry on this Server Component).
                entry.kind === "carousel" ? (
                  <div key={entry.id} className={READING_WIDTH_CLASS}>
                    <ImageCarouselView images={entry.images} label={chrome.theory.carouselLabel} />
                  </div>
                ) : (
                  <div
                    key={entry.block.id}
                    className={entry.block.type === "heading" ? HEADING_WIDTH_CLASS : READING_WIDTH_CLASS}
                  >
                    <TeaserBlock block={entry.block} lang={lang} />
                  </div>
                ),
              )}
            </div>
          )}
          <section className="flex flex-col items-center gap-4 rounded-2xl border-2 border-ink bg-card px-6 py-10 text-center shadow-offset">
            <h2 className="text-lg font-semibold text-foreground">{signIn.title}</h2>
            <p className="max-w-sm text-sm text-muted-foreground sm:text-base">{signIn.body}</p>
            <Link href={`/login?${new URLSearchParams({ next: lessonPath }).toString()}`} className={SUBMIT_BUTTON_CLASS}>
              {signIn.cta}
            </Link>
            {state.openLesson && (
              <p className="max-w-sm text-sm text-muted-foreground">
                {signIn.openLessonLead}{" "}
                <Link
                  href={`/courses/${courseSlug}/${state.openLesson.slug}`}
                  className="font-medium text-brand-text underline underline-offset-2 hover:text-foreground"
                >
                  {state.openLesson.title}
                </Link>
              </p>
            )}
            <Link href={`/courses/${courseSlug}`} className={BACK_BUTTON_CLASS}>
              {back}
            </Link>
          </section>
        </div>
      )}
    </div>
  );
}
