import type { Metadata } from "next";
import { cookies } from "next/headers";
import { parseSurfaceLang, SURFACE_LANG_COOKIE } from "@/lib/alliengll/surfaceLang";
import { daySeed, phraseRotation } from "@/lib/coursePhrases/pool";
import { pickupLabels } from "@/lib/dinoGame/engine";
import { getPublishedCourses } from "@/lib/publicCatalogue";
import { getSignedInAccount } from "@/lib/signedInAccount";
// Direct path, not the lesson-player barrel (docs/decisions/0059).
import { LESSON_HEADER_COLUMN_CLASS } from "@/app/components/lesson-player/columnLayout";
import { AccountPill } from "../AccountPill";
import { BandTopBar } from "../BandTopBar";
import { LanguageToggle } from "../LanguageToggle";
import { LANGUAGE_LABEL } from "../languageLabel";
import { PAPER_EMPTY_BOX_CLASS, PAPER_LINK_CLASS } from "../surfaceClasses";
import Link from "next/link";
import { DinoGame } from "./DinoGame";
import { RunnerDino } from "./RunnerDino";
import { dinoCopy } from "./dinoCopy";

export async function generateMetadata(): Promise<Metadata> {
  const lang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);
  // A secret: reached from the landing's dino, never from search.
  return { title: dinoCopy[lang].metaTitle, robots: { index: false } };
}

/**
 * The secret dino game at `/dino` (docs/decisions/0278), reached from the landing's talking
 * dino (three presses, 0277 step 7). The things to collect are the listed courses' signature
 * phrases (their chip labels), read live; with none, the page says to come back. The saved
 * EN/RU choice, with the top bar's toggle (docs/decisions/0363): its re-render keeps DinoGame
 * mounted, and the loop reads the run from a ref, so a run goes on. `proxy.ts` gates only /app, /studio, /my
 * and /preview, so /dino passes signed in or out.
 */
export default async function DinoPage() {
  const [courses, signedIn, cookieStore] = await Promise.all([getPublishedCourses(), getSignedInAccount(), cookies()]);
  const lang = parseSurfaceLang(cookieStore.get(SURFACE_LANG_COOKIE)?.value);
  const t = dinoCopy[lang];
  const labels = pickupLabels(phraseRotation(courses, daySeed(new Date())).map((p) => p.chip));

  return (
    <main className="grid-paper flex-1">
      <div className={`${LESSON_HEADER_COLUMN_CLASS} flex w-full flex-col gap-6 pb-16 pt-5 sm:gap-8 lg:pb-24 lg:pt-6`}>
        <BandTopBar
          back={{ href: "/courses", label: t.back }}
          toggle={<LanguageToggle lang={lang} label={LANGUAGE_LABEL[lang]} tall />}
          backIconOnPhone
          account={signedIn ? <AccountPill account={signedIn} lang={lang} /> : undefined}
        />
        <header className="flex flex-col gap-2">
          <p className="font-accent text-2xl font-bold text-brand-text">{t.eyebrow}</p>
          <h1 className="font-display text-3xl font-extrabold leading-tight text-foreground sm:text-4xl">{t.title}</h1>
          <p className="max-w-2xl text-base leading-relaxed text-muted-foreground">{t.lead}</p>
        </header>
        {labels.length === 0 ? (
          <section className={`${PAPER_EMPTY_BOX_CLASS} flex flex-col items-start gap-2 p-6`}>
            <h2 className="font-display text-xl font-extrabold text-foreground">{t.emptyTitle}</h2>
            <p className="text-sm text-muted-foreground">{t.emptyText}</p>
            <Link href="/courses" className={PAPER_LINK_CLASS}>
              {t.emptyLink}
            </Link>
          </section>
        ) : (
          <DinoGame lang={lang} labels={labels} dino={<RunnerDino />} />
        )}
      </div>
    </main>
  );
}
