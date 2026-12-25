import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ArrowRight, Check } from "lucide-react";
import { parseSurfaceLang, SURFACE_LANG_COOKIE, type SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { getSignedInAccount } from "@/lib/signedInAccount";
import { preferredCurrency } from "@/lib/payments/preferredCurrency";
import { PRACTICE_LEVEL } from "@/lib/whatsNext/data";
import { practicePath } from "@/lib/whatsNext/practice";
import { moreCoursesLabel } from "@/lib/whatsNext/moreCourses";
import { getCourseRecordings, type CourseRecordings } from "@/lib/whatsNext/recordings";
import { getWhatsNextPage, type CourseCard, type PackageBandView } from "@/lib/whatsNext/server";
import { PlainImage } from "@/app/components/PlainImage";
import { SignedAudio } from "@/app/components/voice/SignedAudio";
// Direct paths, not the lesson-player barrel (docs/decisions/0059).
import { LESSON_READING_FRAME_CLASS } from "@/app/components/lesson-player/columnLayout";
import { AccountPill } from "../../../AccountPill";
import { BandTopBar } from "../../../BandTopBar";
import { LanguageToggle } from "../../../LanguageToggle";
import { LANGUAGE_LABEL } from "../../../languageLabel";
import {
  HERO_ENTER_CLASS,
  OFFSET_CTA_CLASS,
  OUTLINE_CTA_CLASS,
  PAPER_LINK_CLASS,
  PAPER_PANEL_CLASS,
  PAPER_PILL_CLASS,
  PAPER_PILL_HIGHLIGHT_CLASS,
} from "../../../surfaceClasses";
import { outsideBlock, whatsNextCopy, type WhatsNextCopy } from "./whatsNextCopy";
import { PriceRow } from "./PriceRow";

const SONGS_HREF = "/courses?topic=songs";

export async function generateMetadata(): Promise<Metadata> {
  const lang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);
  return { title: whatsNextCopy[lang].metaTitle, robots: { index: false } };
}

/**
 * "What's next?" (PROG-028, docs/decisions/0354): the page one tap from the course-complete card
 * and the course hero, after a course the spec lists. Server-rendered in the saved RU/EN choice
 * (Decision 1), with the top bar's toggle (docs/decisions/0363). Its client JS is that toggle and
 * SignedAudio, only when both recordings are drawn; SignedAudio keeps its first URL in state, so a
 * recording that is playing goes on through the switch's re-render.
 *
 * Which screen is lib/whatsNext's (resolve.ts over SQL's lesson states, server.ts):
 *   course   the learner's two recordings, the next course in the package's cycle, the package
 *            band (only with a bundle offer for the learner's owned count), the other direction;
 *            a learner who owns the package sees "Already in your package" and neither of the last two
 *   package  every live course of the package complete: the ticked list, the next package or
 *            the songs, and "I want more practice at A2/B1" while a package of that level is left
 *            (PROG-029, /practice/[level])
 *   outside  a song or film course: the next one, and the package link
 * A signed-in learner who has not finished the course, and any course the spec does not list,
 * go to the course page.
 */
export default async function WhatsNextPage({ params }: { params: Promise<{ courseSlug: string }> }) {
  const { courseSlug } = await params;
  const [signedIn, cookieStore, headerStore] = await Promise.all([getSignedInAccount(), cookies(), headers()]);
  const page = await getWhatsNextPage(courseSlug, {
    signedIn: signedIn !== null,
    preferredCurrency: preferredCurrency(headerStore.get("x-vercel-ip-country")),
  });
  if (page.kind === "not_found") notFound();
  if (page.kind === "course_page") redirect(`/courses/${courseSlug}`);

  const lang = parseSurfaceLang(cookieStore.get(SURFACE_LANG_COOKIE)?.value);
  const c = whatsNextCopy[lang];
  const recordings = signedIn && page.kind !== "package" ? await getCourseRecordings(page.courseId) : null;

  let eyebrow: string;
  let headline: string;
  let body: ReactNode;
  if (page.kind === "course") {
    eyebrow = c.finished(page.finishedTitle);
    headline = c.headlines[courseSlug] ?? "";
    const pitch = c.pitches[page.target.slug];
    body = (
      <>
        <NextCard
          label={`${c.nextCourse} · ${page.target.level}`}
          card={page.target}
          text={pitch?.text ?? null}
          button={pitch?.button ?? page.target.title}
          note={page.ownsPackage ? c.alreadyInPackage : c.firstLessonFree}
        />
        {page.band && <Band c={c} lang={lang} pkgName={c.packageNames[page.pkg]} band={page.band} />}
        {page.otherDirection && (
          <Link href={`/courses/${page.otherDirection.slug}`} className={PAPER_LINK_CLASS} data-whats-next="other-direction">
            {c.otherDirection[page.pkg]}
            <ArrowRight className="size-4 flex-none" aria-hidden="true" />
          </Link>
        )}
      </>
    );
  } else if (page.kind === "package") {
    const done = c.packageDone[page.pkg];
    const fromA2 = PRACTICE_LEVEL[page.pkg] === "A2";
    eyebrow = c.packageFinished;
    headline = done.headline;
    const t = page.target;
    // A fallback target shows its own practice-card text: the spec's text names the package it chose (Decision 5).
    const pitch = t.kind === "course" && !t.named ? c.practiceCards[t.pkg] : done;
    body = (
      <>
        <ul className="flex flex-col gap-2" data-whats-next="package-courses">
          {page.courses.map((course) => (
            <li key={course.slug} className="flex min-w-0 items-center gap-3 rounded-xl border-2 border-ink bg-card px-4 py-3">
              <Check className="size-5 flex-none text-brand-text" aria-hidden="true" />
              <span className="min-w-0 break-words font-display text-base font-extrabold text-foreground">{course.title}</span>
            </li>
          ))}
        </ul>
        {t.kind === "course" ? (
          <NextCard
            label={`${fromA2 ? c.nextLevel : c.nextPackage} · ${t.card.level}`}
            card={t.card}
            text={pitch.text}
            button={pitch.button}
            note={fromA2 ? c.tryLevel : c.firstLessonFree}
          />
        ) : (
          <SongsCard label={c.catalogue} title={c.songCourses} text={done.text} button={done.button} />
        )}
        {page.practice && (
          <Link href={practicePath(page.practice)} className={PAPER_LINK_CLASS} data-whats-next="practice-link">
            {c.practiceLink(page.practice)}
            <ArrowRight className="size-4 flex-none" aria-hidden="true" />
          </Link>
        )}
      </>
    );
  } else {
    const block = outsideBlock(c, courseSlug);
    eyebrow = c.finished(page.finishedTitle);
    headline = block?.headline ?? "";
    body = (
      <>
        {page.target ? (
          <NextCard
            label={`${c.nextCourse} · ${page.target.level}`}
            card={page.target}
            text={block?.text ?? null}
            button={block?.button ?? page.target.title}
            note={c.firstLessonFree}
          />
        ) : (
          <SongsCard label={c.catalogue} title={c.songCourses} text={block?.text ?? null} button={block?.button ?? c.songCourses} />
        )}
        {page.packageLink && (
          <Link href={`/courses/${page.packageLink.slug}`} className={PAPER_LINK_CLASS} data-whats-next="package-link">
            {c.outsidePackageLink}
            <ArrowRight className="size-4 flex-none" aria-hidden="true" />
          </Link>
        )}
      </>
    );
  }

  return (
    <main className="grid-paper flex flex-1 flex-col" data-whats-next-state={page.kind}>
      <section>
        <div className={`${LESSON_READING_FRAME_CLASS} relative flex flex-col gap-8 pb-6 pt-5 sm:pb-8 lg:pt-6`}>
          <BandTopBar
            back={{ href: `/courses/${courseSlug}`, label: c.backToCourse }}
            toggle={<LanguageToggle lang={lang} label={LANGUAGE_LABEL[lang]} tall />}
            backIconOnPhone
            account={signedIn && <AccountPill account={signedIn} lang={lang} />}
          />
          <div className={`${HERO_ENTER_CLASS} flex flex-col items-start gap-3`}>
            <span className={`${PAPER_PILL_HIGHLIGHT_CLASS} max-w-full`}>
              <span className="min-w-0 break-words">{eyebrow}</span>
            </span>
            <h1 className="text-balance break-words font-display text-3xl font-extrabold leading-tight tracking-tight text-foreground sm:text-4xl">
              {headline}
            </h1>
          </div>
        </div>
      </section>

      <div className={`${LESSON_READING_FRAME_CLASS} flex flex-col items-start gap-6 pb-12 pt-2 sm:pb-16`}>
        {recordings && <Recordings c={c} recordings={recordings} />}
        {body}
        <Link href="/start" className={PAPER_LINK_CLASS} data-whats-next="help">
          {c.helpMeChoose}
        </Link>
      </div>
    </main>
  );
}

function Recordings({ c, recordings }: { c: WhatsNextCopy; recordings: CourseRecordings }) {
  return (
    <section className={`${PAPER_PANEL_CLASS} flex w-full flex-col gap-4 p-5 sm:p-6`} data-whats-next="recordings">
      <h2 className="font-display text-lg font-extrabold text-foreground">{c.listen}</h2>
      {(
        [
          [c.before, recordings.before, PAPER_PILL_CLASS],
          [c.after, recordings.after, PAPER_PILL_HIGHLIGHT_CLASS],
        ] as const
      ).map(([label, take, pill]) => (
        <div key={take.takeId} className="flex min-w-0 flex-col gap-2">
          <span className={`w-fit ${pill}`}>{label}</span>
          <SignedAudio submissionId={take.takeId} initialUrl={take.url} />
        </div>
      ))}
      {recordings.summary && (
        <p className="rounded-xl bg-brand-subtle px-4 py-3 text-sm text-foreground sm:text-base" data-whats-next="summary">
          {recordings.summary}
        </p>
      )}
    </section>
  );
}

function NextCard({
  label,
  card,
  text,
  button,
  note,
}: {
  label: string;
  card: CourseCard;
  text: string | null;
  button: string;
  note: string;
}) {
  return (
    <section className={`${PAPER_PANEL_CLASS} flex w-full flex-col overflow-hidden`} data-whats-next="next-course">
      {card.coverImageUrl && (
        <div className="relative aspect-video w-full border-b-2 border-ink bg-muted">
          <PlainImage src={card.coverImageUrl} alt="" fill className="object-cover" sizes="(min-width: 640px) 576px, 100vw" />
        </div>
      )}
      <div className="flex flex-col items-start gap-3 p-5 sm:p-6">
        <span className={PAPER_PILL_CLASS}>{label}</span>
        <h2 className="break-words font-display text-2xl font-extrabold leading-tight text-foreground">{card.title}</h2>
        {text && <p className="text-base leading-relaxed text-muted-foreground">{text}</p>}
        <Link href={card.href} className={`${OFFSET_CTA_CLASS} mt-2 max-w-full`}>
          <span className="min-w-0 text-balance">{button}</span>
          <ArrowRight className="size-4 flex-none transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
        </Link>
        <p className="text-sm text-muted-foreground" data-whats-next="note">
          {note}
        </p>
      </div>
    </section>
  );
}

function SongsCard({ label, title, text, button }: { label: string; title: string; text: string | null; button: string }) {
  return (
    <section className={`${PAPER_PANEL_CLASS} flex w-full flex-col items-start gap-3 p-5 sm:p-6`} data-whats-next="songs">
      <span className={PAPER_PILL_CLASS}>{label}</span>
      <h2 className="break-words font-display text-2xl font-extrabold leading-tight text-foreground">{title}</h2>
      {text && <p className="text-base leading-relaxed text-muted-foreground">{text}</p>}
      <Link href={SONGS_HREF} className={`${OFFSET_CTA_CLASS} mt-2 max-w-full`}>
        <span className="min-w-0 text-balance">{button}</span>
        <ArrowRight className="size-4 flex-none" aria-hidden="true" />
      </Link>
    </section>
  );
}

function Band({ c, lang, pkgName, band }: { c: WhatsNextCopy; lang: SurfaceLang; pkgName: string; band: PackageBandView }) {
  return (
    <section className={`${PAPER_PANEL_CLASS} flex w-full flex-col items-start gap-3 p-5 sm:p-6`} data-whats-next="band">
      <span className={PAPER_PILL_CLASS}>{c.packageLabel(pkgName)}</span>
      <h2 className="font-display text-xl font-extrabold text-foreground">{moreCoursesLabel(band.price.courses, lang)}</h2>
      <p className="break-words text-sm text-muted-foreground">{band.titles.join(" · ")}</p>
      <PriceRow price={band.price} currency={band.currency} lang={lang} instead={c.instead} save={c.save} />
      <Link href={band.buyHref} className={`${OUTLINE_CTA_CLASS} mt-1`}>
        {c.getPackage}
      </Link>
    </section>
  );
}
