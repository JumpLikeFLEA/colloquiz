import Link from "next/link";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import type { HomeCourseCard } from "@/lib/learnerHomeData";
import { segments, type MainBlock as Main, type MyCourseInput, type Segment } from "@/lib/myLearning/home";
import { START_PATH } from "@/lib/onboarding/nav";
import { OFFSET_CTA_CLASS, OUTLINE_CTA_CLASS } from "../surfaceClasses";
import { CourseCover } from "./CourseCover";
import { FlyingDino } from "./FlyingDino";
import { myCopy } from "./myCopy";

/**
 * The block's frame (0362): a 2px ink outline, a ~20px radius and the offset shadow. The lilac is
 * `night-cloud`, theme-invariant, so the text on it is `highlight-foreground` (fixed ink) in both
 * themes.
 */
export const MY_BLOCK_CLASS = "rounded-[20px] border-2 border-ink shadow-offset";
const LILAC_CLASS = `${MY_BLOCK_CLASS} relative flex flex-wrap items-center gap-x-10 gap-y-6 overflow-hidden bg-night-cloud p-5 text-highlight-foreground sm:p-8`;
const TITLE_CLASS = "text-balance font-display text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl";

const SEGMENT_CLASS: Record<Segment, string> = { done: "bg-brand", current: "bg-highlight", todo: "bg-card" };

/** One segment per lesson: complete `bg-brand`, the Continue lesson `bg-highlight`, the rest `bg-card`. */
export function LessonSegments({ card }: { card: MyCourseInput }) {
  return (
    <span aria-hidden="true" data-my-segments className="flex w-full max-w-[420px] gap-1.5">
      {segments(card).map((s, i) => (
        <span key={i} data-segment={s} className={`h-3.5 flex-1 rounded-full border-2 border-ink ${SEGMENT_CLASS[s]}`} />
      ))}
    </span>
  );
}

/**
 * The main block at the top of /my (docs/decisions/0362): New (start for free), Continue (the course
 * opened last), Start (a purchased course not started) or Choose (nothing left). The pick is
 * lib/myLearning/home.ts's `pickMain`; this only draws it. The "where you stopped" line has no text
 * source yet, so it is never drawn.
 */
export function MainBlock({ lang, main }: { lang: SurfaceLang; main: Main<HomeCourseCard> }) {
  const m = myCopy[lang];

  if (main.kind === "new" || main.kind === "choose") {
    return (
      <section data-my="main" data-main={main.kind} className={LILAC_CLASS}>
        <div className="flex min-w-0 flex-[1_1_300px] flex-col items-start gap-4">
          <h2 className={TITLE_CLASS}>{main.kind === "new" ? m.newTitle : m.chooseNext}</h2>
          {main.kind === "new" && <p className="max-w-md text-base sm:text-lg">{m.newBody}</p>}
          <div className="mt-1 flex flex-wrap gap-3">
            {main.kind === "new" && (
              <Link href={START_PATH} prefetch={false} className={OFFSET_CTA_CLASS}>
                {m.startQuiz}
              </Link>
            )}
            <Link href="/courses" className={main.kind === "new" ? OUTLINE_CTA_CLASS : OFFSET_CTA_CLASS}>
              {m.browseCourses}
            </Link>
          </div>
        </div>
        <FlyingDino />
      </section>
    );
  }

  const { card } = main;
  const href = main.kind === "continue" ? `/courses/${card.course.slug}/${card.continueLesson!.slug}` : main.href;
  return (
    <section data-my="main" data-main={main.kind} className={LILAC_CLASS}>
      <div className="w-full max-w-[380px] flex-[1_1_240px]">
        <CourseCover course={card.course} sizes="(min-width: 640px) 380px, 100vw" />
      </div>
      <div className="flex min-w-0 flex-[1_1_320px] flex-col items-start gap-3.5">
        {main.kind === "continue" && <span className="text-sm font-semibold sm:text-base">{m.lessonOf(main.lessonNumber, card.progress.total)}</span>}
        <h2 className={`${TITLE_CLASS} break-words`}>{card.course.title}</h2>
        {main.kind === "continue" && <LessonSegments card={card} />}
        <Link href={href} prefetch={false} className={`${OFFSET_CTA_CLASS} mt-2`}>
          {main.kind === "continue" ? m.continueLesson : m.startCourse}
        </Link>
      </div>
    </section>
  );
}
