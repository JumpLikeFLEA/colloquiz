import Link from "next/link";
import type { CatalogueCourse } from "@/lib/courseCatalogue";
import type { PoolPhrase } from "@/lib/coursePhrases/pool";
import { phraseChips } from "@/lib/coursePhrases/pool";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { CourseCard } from "./CourseCard";
import { DinoTalker } from "./DinoTalker";
import { landingCopy } from "./landingCopy";

/**
 * The landing's courses block below its heading (docs/decisions/0277, step 5): phrase chips,
 * then a stage where the small dino says the first phrase of the day's rotation, and the card
 * of the course that teaches it. Laid out after the owner's prototype
 * (`docs/design/alina-cher/Main.dc.html`): the dino stands on a dashed ground line with a
 * crossed-out "uhh… um" beside it, the bubble rises from its mouth, a hand-written line points
 * at the card. From `lg` the three sit in one row; below it they stack (dino, line, card) and the
 * arrow points down.
 *
 * Static: a Server Component, rendered once per language by page.tsx and picked by the client
 * `LandingContent` (the `account` pattern, 0086), so it adds no client JS. The first phrase is in
 * the HTML. Each chip is a link to the course that teaches its phrase, so the block works with no
 * script at all. The rotation, the "next phrase" dino button and the secret are step 6.
 */
export function CoursesStage({
  lang,
  rotation,
  courses,
}: {
  lang: SurfaceLang;
  rotation: PoolPhrase[];
  courses: CatalogueCourse[];
}) {
  const t = landingCopy[lang];
  const current = rotation[0];
  const course = current ? courses.find((c) => c.slug === current.courseSlug) : undefined;
  if (!current || !course) return null;
  const chips = phraseChips(rotation);

  return (
    <div className="flex flex-col gap-6">
      <ul aria-label={t.stage.chipsLabel} className="flex flex-wrap gap-2">
        {chips.map((p) => (
          <li key={p.id}>
            <Link
              href={`/courses/${p.courseSlug}`}
              lang="en"
              className={`inline-flex min-h-11 items-center rounded-full border-2 px-4 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-paper motion-reduce:transition-none ${
                p.id === current.id
                  ? "border-brand bg-brand text-white"
                  : "border-ink bg-card text-foreground hover:bg-brand-subtle"
              }`}
            >
              {p.chip}
            </Link>
          </li>
        ))}
      </ul>

      <div data-paper-quiet className="flex flex-col gap-4 lg:flex-row lg:items-end lg:gap-7 lg:border-b-[3px] lg:border-dashed lg:border-ink">
        <div className="relative h-72 w-[22.5rem] max-w-full flex-none border-b-[3px] border-dashed border-ink lg:border-b-0">
          <div aria-hidden="true" className="absolute bottom-[150px] left-1 flex -rotate-6 flex-col items-start gap-0.5">
            <span className="rounded-full border-2 border-muted-foreground px-3 py-0.5 font-accent text-lg text-muted-foreground line-through">
              {t.comic.um}
            </span>
            <span className="pl-2.5 font-accent text-base text-muted-foreground">{t.stage.before}</span>
          </div>

          <p
            lang="en"
            className="absolute bottom-24 left-28 max-w-[min(15rem,calc(100%-7rem))] break-words rounded-[18px_18px_18px_4px] border-2 border-ink bg-card px-4 py-3 font-display text-base font-extrabold leading-tight text-foreground shadow-[4px_4px_0_0_var(--brand)] sm:text-lg"
          >
            {current.text}
          </p>

          <div className="absolute bottom-0 left-0 w-[150px]">
            <DinoTalker />
          </div>
        </div>

        <div aria-hidden="true" className="flex items-center gap-2 self-start font-accent text-xl font-bold text-brand-text lg:mb-8 lg:flex-col lg:gap-1 lg:self-center">
          <span>{t.stage.teaches}</span>
          <svg width="70" height="20" viewBox="0 0 70 20" fill="none" className="hidden stroke-brand-text lg:block" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 12 C20 4 40 16 62 9" />
            <path d="M54 3 L63 9 L55 16" />
          </svg>
          <svg width="20" height="36" viewBox="0 0 20 36" fill="none" className="stroke-brand-text lg:hidden" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
            <path d="M10 3 C4 12 16 20 10 31" />
            <path d="M4 25 L10 32 L16 25" />
          </svg>
        </div>

        <div className="min-w-0 flex-1 lg:mb-7 lg:max-w-[27.5rem]">
          <CourseCard course={course} lang={lang} />
        </div>
      </div>
    </div>
  );
}
