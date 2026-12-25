import Link from "next/link";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import type { HomeCourseCard } from "@/lib/learnerHomeData";
import { courseStatus, lessonNumber } from "@/lib/myLearning/home";
import { PAPER_LINK_CLASS } from "../surfaceClasses";
import { CourseCover } from "./CourseCover";
import { myCopy } from "./myCopy";

/**
 * My courses on /my (docs/decisions/0362): every listed course but the main block's, in
 * lib/myLearning/home.ts's order, each a link to its course page with a 4:3 cover, the title, a thin
 * bar (complete `bg-brand`, the rest `bg-muted`) and its status. Two per row at 360px. The average
 * score is not shown here; it stays on the course page, never blended with the lesson count.
 */
export function MyCourses({ lang, cards }: { lang: SurfaceLang; cards: readonly HomeCourseCard[] }) {
  const m = myCopy[lang];
  return (
    <section data-my="my-courses" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1">
        <h2 className="font-display text-2xl font-extrabold leading-tight tracking-tight text-foreground">{m.myCoursesTitle}</h2>
        <Link href="/courses" className={PAPER_LINK_CLASS}>
          {m.allCourses}
        </Link>
      </div>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,150px),1fr))] gap-x-4 gap-y-7 sm:gap-x-6">
        {cards.map((card) => {
          const status = courseStatus(card);
          const label = status === "finished" ? m.finished : status === "not_started" ? m.notStarted : m.lessonOf(lessonNumber(card), card.progress.total);
          return (
            <li key={card.course.id} className="min-w-0" data-course-status={status}>
              <Link
                href={`/courses/${card.course.slug}`}
                className="group flex flex-col gap-2.5 rounded-2xl text-foreground outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-4 focus-visible:ring-offset-paper"
              >
                <CourseCover course={card.course} sizes="(min-width: 1040px) 240px, 50vw" />
                <span className="break-words text-base font-bold leading-snug group-hover:underline">{card.course.title}</span>
                <span aria-hidden="true" className="flex gap-1">
                  {card.lessons.map((l, i) => (
                    <span key={i} className={`h-2.5 flex-1 rounded-full ${l.complete ? "bg-brand" : "bg-muted"}`} />
                  ))}
                </span>
                <span className="text-sm font-medium text-muted-foreground">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
