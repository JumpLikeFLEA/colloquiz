import type { Metadata } from "next";
import Link from "next/link";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { parseSurfaceLang, SURFACE_LANG_COOKIE, type SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { getSignedInAccount } from "@/lib/signedInAccount";
import { preferredCurrency } from "@/lib/payments/preferredCurrency";
import { moreCoursesLabel } from "@/lib/whatsNext/moreCourses";
import { packageTag, parsePracticeLevel } from "@/lib/whatsNext/practice";
import { getPracticePage, type PracticeCardView } from "@/lib/whatsNext/server";
import { PlainImage } from "@/app/components/PlainImage";
// Direct paths, not the lesson-player barrel (docs/decisions/0059).
import { LESSON_READING_FRAME_CLASS } from "@/app/components/lesson-player/columnLayout";
import { AccountPill } from "../../AccountPill";
import { BandTopBar } from "../../BandTopBar";
import { LanguageToggle } from "../../LanguageToggle";
import { LANGUAGE_LABEL } from "../../languageLabel";
import { HERO_ENTER_CLASS, OFFSET_CTA_CLASS, PAPER_LINK_CLASS, PAPER_PANEL_CLASS, PAPER_PILL_CLASS } from "../../surfaceClasses";
import { whatsNextCopy, type WhatsNextCopy } from "../../courses/[courseSlug]/next/whatsNextCopy";
import { PriceRow } from "../../courses/[courseSlug]/next/PriceRow";

export async function generateMetadata(): Promise<Metadata> {
  const lang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);
  return { title: whatsNextCopy[lang].practiceHeading, robots: { index: false } };
}

/**
 * "What would you like to practise?" (PROG-029, docs/decisions/0354 Decision 6): reached from the
 * package screen's "I want more practice at A2/B1". One card per package of the level with a live
 * course the learner has not completed: the spec's text, the package price (the top-up when part of
 * it is owned, 0355), and "Try it for free" into the card's course. Public, in the saved RU/EN
 * choice with the top bar's toggle (0363), a Server Component with no client JS of its own beyond
 * it. A level other than a2/b1
 * is a 404; a level with nothing left goes to the catalogue.
 */
export default async function PracticePage({ params }: { params: Promise<{ level: string }> }) {
  const level = parsePracticeLevel((await params).level);
  if (!level) notFound();
  const [signedIn, cookieStore, headerStore] = await Promise.all([getSignedInAccount(), cookies(), headers()]);
  const page = await getPracticePage(level, {
    signedIn: signedIn !== null,
    preferredCurrency: preferredCurrency(headerStore.get("x-vercel-ip-country")),
  });
  if (page.kind === "empty") redirect("/courses");

  const lang = parseSurfaceLang(cookieStore.get(SURFACE_LANG_COOKIE)?.value);
  const c = whatsNextCopy[lang];

  return (
    <main className="grid-paper flex flex-1 flex-col" data-practice-level={level} data-practice-cards={page.cards.length}>
      <section>
        <div className={`${LESSON_READING_FRAME_CLASS} relative flex flex-col gap-8 pb-6 pt-5 sm:pb-8 lg:pt-6`}>
          <BandTopBar
            back={{ href: "/courses", label: c.catalogue }}
            toggle={<LanguageToggle lang={lang} label={LANGUAGE_LABEL[lang]} tall />}
            account={signedIn && <AccountPill account={signedIn} lang={lang} />}
          />
          <h1
            className={`${HERO_ENTER_CLASS} text-balance break-words font-display text-3xl font-extrabold leading-tight tracking-tight text-foreground sm:text-4xl`}
          >
            {page.heading === "one" ? c.practiceHeadingOne(level) : c.practiceHeading}
          </h1>
        </div>
      </section>

      <div className={`${LESSON_READING_FRAME_CLASS} flex flex-col items-start gap-6 pb-12 pt-2 sm:pb-16`}>
        {page.cards.map((card) => (
          <PracticeCard key={card.pkg} c={c} lang={lang} card={card} />
        ))}
        <Link href="/start" className={PAPER_LINK_CLASS} data-practice="help">
          {c.helpMeChoose}
        </Link>
      </div>
    </main>
  );
}

function PracticeCard({ c, lang, card }: { c: WhatsNextCopy; lang: SurfaceLang; card: PracticeCardView }) {
  const pitch = c.practiceCards[card.pkg];
  const { band } = card;
  return (
    <section className={`${PAPER_PANEL_CLASS} flex w-full flex-col overflow-hidden`} data-practice="card" data-practice-package={card.pkg}>
      {card.course.coverImageUrl && (
        <div className="relative aspect-video w-full border-b-2 border-ink bg-muted">
          <PlainImage src={card.course.coverImageUrl} alt="" fill className="object-cover" sizes="(min-width: 640px) 576px, 100vw" />
        </div>
      )}
      <div className="flex flex-col items-start gap-3 p-5 sm:p-6">
        <span className={PAPER_PILL_CLASS}>{packageTag(card.pkg, lang)}</span>
        <h2 className="break-words font-display text-2xl font-extrabold leading-tight text-foreground">{c.packageNames[card.pkg]}</h2>
        <p className="text-base leading-relaxed text-muted-foreground">{pitch.text}</p>
        {band && (
          <div className="flex flex-col items-start gap-1" data-practice="price">
            <span className="text-sm font-semibold text-muted-foreground">
              {band.full ? c.fullPackage : moreCoursesLabel(band.price.courses, lang)}
            </span>
            <PriceRow price={band.price} currency={band.currency} lang={lang} instead={c.instead} save={c.save} />
          </div>
        )}
        <Link href={card.course.href} className={`${OFFSET_CTA_CLASS} mt-2 max-w-full`}>
          <span className="min-w-0 text-balance">{pitch.button}</span>
          <ArrowRight className="size-4 flex-none transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
        </Link>
        {card.ownsPackage && (
          <p className="text-sm text-muted-foreground" data-practice="owned">
            {c.alreadyInPackage}
          </p>
        )}
      </div>
    </section>
  );
}
