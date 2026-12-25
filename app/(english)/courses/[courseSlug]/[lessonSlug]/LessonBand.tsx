import type { ReactNode } from "react";
import { ClipboardList, Clock, ListChecks } from "lucide-react";
import { alliengllCopy } from "@/lib/alliengll/copy";
import { copyRu } from "@/lib/alliengll/copyRu";
import { fillTemplate } from "@/lib/alliengll/fillTemplate";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { pluralize } from "@/lib/pluralCategory";
// Direct path, not the lesson-player barrel (docs/decisions/0059).
import { LESSON_READING_FRAME_CLASS } from "@/app/components/lesson-player/columnLayout";
import { BandTopBar } from "../../../BandTopBar";
import { LanguageToggle } from "../../../LanguageToggle";
import { LANGUAGE_LABEL } from "../../../languageLabel";
import { HERO_ENTER_CLASS, PAPER_PILL_CLASS, PAPER_PILL_HIGHLIGHT_CLASS } from "../../../surfaceClasses";

/**
 * The lesson page's header (docs/decisions/0079 D5): a compact version of
 * the course page's hero, on the Alina Cher grid paper with an ink rule under
 * it (SHELL-028, docs/decisions/0166; a gradient band before that). It holds `BandTopBar` with the
 * EN/RU switch and "← Back to course" (docs/decisions/0364, reversing 0080 Decision 5: lesson
 * chrome follows the saved choice), the course title, the lesson title, its description, and
 * "Lesson N of M · K min · J exercises", in `lang`. The switch is the 0363 pages' one, 44px high;
 * signed in, BandTopBar stacks it under the logo and the pill below `sm`; signed out (and in the
 * preview and Visitor view) it is one row whose back link shows only its arrow below `sm`.
 *
 * Everything sits in `LESSON_READING_FRAME_CLASS`, so the title starts at
 * the same x as the theory and exercises below it. The old header put an
 * `<h1>` at the edge of the 1024px column, over content centred at 672px.
 *
 * A Server Component: page.tsx renders it and hands it to the client
 * `LessonPageClient` as a node, so its markup and icons cost no client JS
 * (the 0078 Decision 5 pattern). The paid "not_available" state renders
 * the same band (D8), which is why the lesson-specific fields are plain
 * props rather than a `PublicLesson`. `account` is the signed-in learner's
 * `AccountPill` (SHELL-040, docs/decisions/0252), in the same `lang`; null for
 * a signed-out visitor, the author's preview and the Visitor view.
 */
export function LessonBand({
  courseSlug,
  courseTitle,
  title,
  description,
  position,
  estimatedMinutes,
  itemCount,
  account,
  homework = null,
  lang,
}: {
  courseSlug: string;
  courseTitle: string;
  title: string;
  description: string | null;
  position: { index: number; total: number } | null;
  estimatedMinutes: number | null;
  itemCount: number;
  account: ReactNode;
  /** The signed-in learner's homework pill text for this lesson (TCH-005,
   * docs/decisions/0152), already formatted; null shows no pill. */
  homework?: string | null;
  /** The saved choice (docs/decisions/0364), read once by the page. */
  lang: SurfaceLang;
}) {
  const p = lang === "ru" ? copyRu.player : alliengllCopy.player;

  return (
    <section className="grid-paper border-b-2 border-ink">
      <div className={`${LESSON_READING_FRAME_CLASS} relative flex flex-col gap-8 pb-10 pt-5 sm:pb-12 lg:pt-6`}>
        <BandTopBar
          back={{ href: `/courses/${courseSlug}`, label: p.backToCourse }}
          toggle={<LanguageToggle lang={lang} label={LANGUAGE_LABEL[lang]} tall />}
          account={account}
          // 0363 D3: signed out at 360px the one row measured -25px of slack in English (logo,
          // switch, "Back to course"; e2e/lessonLanguage.spec.ts, docs/decisions/0364), so below
          // `sm` the back link is its arrow. The stacked signed-in bar ignores it.
          backIconOnPhone
        />
        <div className={`${HERO_ENTER_CLASS} flex flex-col items-start gap-3`}>
          <p className="line-clamp-1 font-accent text-xl leading-none text-brand-text">{courseTitle}</p>
          <h1 id="lesson-title" tabIndex={-1} className="text-balance font-display text-3xl font-extrabold leading-tight tracking-tight text-foreground sm:text-4xl">{title}</h1>
          {description && <p className="text-base text-muted-foreground">{description}</p>}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {position && (
              <span className={PAPER_PILL_HIGHLIGHT_CLASS}>
                {fillTemplate(p.lesson, { n: position.index, m: position.total })}
              </span>
            )}
            {estimatedMinutes !== null && (
              <span className={PAPER_PILL_CLASS}>
                <Clock className="size-3.5" aria-hidden="true" />
                {estimatedMinutes} {p.minutes}
              </span>
            )}
            {homework && (
              <span className={PAPER_PILL_CLASS} data-homework-pill>
                <ClipboardList className="size-3.5" aria-hidden="true" />
                {homework}
              </span>
            )}
            {itemCount > 0 && (
              <span className={PAPER_PILL_CLASS}>
                <ListChecks className="size-3.5" aria-hidden="true" />
                {itemCount} {pluralize(itemCount, lang, p.exercises)}
              </span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
