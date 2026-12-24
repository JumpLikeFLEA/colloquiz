import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { formatPrice } from "@/lib/payments/checkout";
import { START_PATH } from "@/lib/onboarding/nav";
import type { ShownCourse, ShownResult, ShownRoute } from "@/lib/onboarding/playable";
import { PACKAGES } from "@/lib/onboarding/routes";
import { checkoutCopy } from "../courses/[courseSlug]/checkoutCopy";
import {
  HERO_ENTER_CLASS,
  OFFSET_CTA_CLASS,
  OUTLINE_CTA_CLASS,
  PAPER_LINK_CLASS,
  PAPER_PANEL_CLASS,
  PAPER_PILL_CLASS,
  PAPER_PILL_HIGHLIGHT_CLASS,
} from "../surfaceClasses";
import { fill, quoted, type StartCopy } from "./startCopy";

/**
 * ONB-002 (docs/decisions/0257) — the result: one card per route, then the
 * songs card when fun led to it, then Start over and See all courses. Server
 * Components, no sign-in ask. What is live and playable was read on the server
 * (lib/onboarding/liveRead.ts). A course row on sale carries the course hero's
 * price and buy link (PAY-012, docs/decisions/0358); "Start for free" stays the
 * main action.
 */

const LINK_CLASS = "font-semibold text-foreground underline underline-offset-4 outline-none hover:text-brand-text focus-visible:ring-2 focus-visible:ring-brand";

/**
 * `card` makes the title's id unique on the page (route-p1-no-way), so each buy link's
 * `aria-describedby` names its own course when a screen reader lists several "Buy the course".
 * A row with no buy link carries no id, so a result with no price is the HTML it was.
 */
function CourseRow({ course, card, copy, lang }: { course: ShownCourse; card: string; copy: StartCopy; lang: SurfaceLang }) {
  const titleId = course.buy ? `route-${card}-${course.slug}` : undefined;
  return (
    <li className="flex flex-col gap-1.5 rounded-xl border border-border bg-background p-3">
      {course.href ? (
        <Link id={titleId} href={course.href} prefetch={false} className={`${LINK_CLASS} min-h-6 [overflow-wrap:anywhere]`}>
          {course.title}
        </Link>
      ) : (
        <span id={titleId} className="font-semibold text-muted-foreground [overflow-wrap:anywhere]">
          {course.title}
        </span>
      )}
      {course.isStart ? <span className={`${PAPER_PILL_HIGHLIGHT_CLASS} self-start text-left`}>{copy.startBadge}</span> : null}
      {course.href === null ? (
        <span className="self-start rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">{copy.comingSoon}</span>
      ) : null}
      {course.buy ? (
        // The course hero's label (CourseHero.tsx, PAY-006); wraps, never truncates, so the price stays readable
        // at 360. -ml-1 lines its text up with the title over PAPER_LINK_CLASS's px-1 (the buy page's way).
        <Link
          href={course.buy.href}
          prefetch={false}
          aria-describedby={titleId}
          className={`${PAPER_LINK_CLASS} -ml-1 max-w-full self-start [overflow-wrap:anywhere]`}
          data-testid="start-buy"
        >
          {`${checkoutCopy[lang].buyCourse} · ${formatPrice(course.buy.offer.amountMinor, course.buy.offer.currency, lang, "short")}`}
        </Link>
      ) : null}
    </li>
  );
}

function RouteCard({
  shown,
  result,
  showSongsNote,
  copy,
  lang,
}: {
  shown: ShownRoute;
  result: ShownResult["result"];
  showSongsNote: boolean;
  copy: StartCopy;
  lang: SurfaceLang;
}) {
  const { route } = shown;
  const pkg = PACKAGES[route.package];
  const said =
    route.quote.kind === "answer"
      ? fill(copy.saidAnswer, {
          answer: quoted(lang, copy.branches[route.quote.branch].options[route.quote.index]),
        })
      : fill(copy.saidGoal, { goal: quoted(lang, copy.q1.options[route.quote.goal]) });
  // work + A2: the line shows whenever work is among the goals, and p1 is the only package it can sit beside.
  const nextStepLine = result.nextStep && route.package === "p1" ? fill(copy.nextStep, { route: copy.packageNames[result.nextStep] }) : null;
  const songsNote = showSongsNote && route.package === "p1" ? copy.songsNote : null;
  return (
    <section className={`${PAPER_PANEL_CLASS} flex flex-col gap-4 p-4 sm:p-6`} aria-labelledby={`route-${route.package}`}>
      <div className="flex flex-col items-start gap-2">
        <span className={PAPER_PILL_CLASS}>{fill(copy.routeTag, { level: pkg.level })}</span>
        <h2 id={`route-${route.package}`} className="text-balance font-display text-2xl font-extrabold leading-tight tracking-tight text-foreground">
          {copy.packageNames[route.package]}
        </h2>
        <p className="text-sm text-muted-foreground sm:text-base">{said}</p>
      </div>
      <ol className="flex flex-col gap-2">
        {shown.courses.map((c) => (
          <CourseRow key={c.slug} course={c} card={route.package} copy={copy} lang={lang} />
        ))}
      </ol>
      {nextStepLine ? <p className="text-sm font-medium text-foreground">{nextStepLine}</p> : null}
      {songsNote ? <p className="text-sm text-muted-foreground">{songsNote}</p> : null}
      {shown.start ? (
        <div className="flex flex-col items-start gap-3">
          {shown.nothingPlayable ? (
            <p className="rounded-xl bg-muted px-4 py-3 text-sm text-foreground">{fill(copy.nothingPlayable, { title: shown.start.title })}</p>
          ) : null}
          <Link href={shown.start.href} prefetch={false} className={OFFSET_CTA_CLASS}>
            {copy.startButton}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      ) : null}
    </section>
  );
}

function SongsCard({ shown, copy, lang }: { shown: ShownResult; copy: StartCopy; lang: SurfaceLang }) {
  if (!shown.songs || !shown.result.songs) return null;
  const alsoFits = shown.result.songs.alsoFits;
  return (
    <section className={`${PAPER_PANEL_CLASS} flex flex-col gap-4 p-4 sm:p-6`} aria-labelledby="route-songs">
      <div className="flex flex-col items-start gap-2">
        <span className={PAPER_PILL_CLASS}>{fill(copy.routeTag, { level: PACKAGES.songs.level })}</span>
        <h2 id="route-songs" className="text-balance font-display text-2xl font-extrabold leading-tight tracking-tight text-foreground">
          {copy.packageNames.songs}
        </h2>
        <p className="text-sm text-muted-foreground sm:text-base">{copy.songsLine}</p>
      </div>
      <ul className="flex flex-col gap-2">
        {shown.songs.length > 0 ? (
          shown.songs.map((c) => <CourseRow key={c.slug} course={c} card="songs" copy={copy} lang={lang} />)
        ) : (
          <li className="self-start rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">{copy.comingSoon}</li>
        )}
      </ul>
      {alsoFits ? (
        <p className="text-sm text-foreground">
          {fill(copy.alsoFits, {
            route: copy.packageNames[alsoFits],
            courses: PACKAGES[alsoFits].courses.map((c) => c.title).join(", "),
          })}
        </p>
      ) : null}
    </section>
  );
}

export function StartResult({ shown, copy, lang }: { shown: ShownResult; copy: StartCopy; lang: SurfaceLang }) {
  const cards = shown.routes.length + (shown.songs ? 1 : 0);
  return (
    <div className="flex flex-col gap-6">
      <div className={`${HERO_ENTER_CLASS} flex flex-col items-start gap-3`}>
        <h1 className="text-balance font-display text-3xl font-extrabold leading-tight tracking-tight text-foreground sm:text-4xl">
          {copy.resultEyebrow}
        </h1>
      </div>
      <div className={cards > 1 ? "grid gap-6 lg:grid-cols-2 lg:items-start" : "max-w-2xl"}>
        {shown.routes.map((r) => (
          <RouteCard key={r.route.package} shown={r} result={shown.result} showSongsNote={shown.showSongsNote} copy={copy} lang={lang} />
        ))}
        <SongsCard shown={shown} copy={copy} lang={lang} />
      </div>
      <div className="flex flex-wrap gap-3">
        <Link href={START_PATH} prefetch={false} className={OUTLINE_CTA_CLASS}>
          {copy.startOver}
        </Link>
        <Link href="/courses" className={OUTLINE_CTA_CLASS}>
          {copy.allCourses}
        </Link>
      </div>
    </div>
  );
}
