import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { parseSurfaceLang, SURFACE_LANG_COOKIE } from "@/lib/alliengll/surfaceLang";
import { matchHref, QUIZ_PATH, quizHref, studyHref } from "@/lib/quiz/href";
import { buildMatch } from "@/lib/quiz/match";
import { QUIZ_MIN } from "@/lib/quiz/modes";
import { getMatchData } from "@/lib/quizData";
import { getSignedInAccount } from "@/lib/signedInAccount";
import { AccountPill } from "../../../AccountPill";
import { BandTopBar } from "../../../BandTopBar";
import { HERO_ENTER_CLASS, PAPER_PILL_HIGHLIGHT_CLASS } from "../../../surfaceClasses";
import { quizCopy } from "../quizCopy";
import { MatchPlayer } from "./MatchPlayer";
import { matchCopy } from "./matchCopy";

export async function generateMetadata(): Promise<Metadata> {
  const lang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);
  return { title: matchCopy[lang].metaTitle, robots: { index: false } };
}

/**
 * The page column: the lesson header's, widened from 760px instead of `lg`, where the grid turns to
 * four columns (VIS-010, docs/decisions/0347): at 760 to 1023px the lesson column's 576px would
 * leave four tiles about 127px wide.
 */
const MATCH_COLUMN_CLASS = "mx-auto max-w-xl min-[760px]:max-w-5xl px-4";

/**
 * VOC-010 (docs/decisions/0344), redesigned by VIS-010 (0347) — Match: six pairs from the learner's
 * words under `?course=` as one grid of twelve tiles, built by lib/quiz/match.ts from a seed (the
 * filter, the UTC day and the attempt `?t=`, so a reload gives the same round and "Play again" a
 * new one). No clock and no best; nothing is stored and no box moves. Signed out goes to /login;
 * under six distinct translations goes back to the hub, which says why.
 */
export default async function MatchPage({ searchParams }: { searchParams: Promise<{ course?: string | string[]; t?: string | string[] }> }) {
  const { course, t } = await searchParams;
  const [data, signedIn, cookieStore] = await Promise.all([getMatchData(course), getSignedInAccount(), cookies()]);
  if (!data || !signedIn) redirect(`/login?${new URLSearchParams({ next: `${QUIZ_PATH}/match` }).toString()}`);
  if (data.distinct < QUIZ_MIN.match) redirect(quizHref(data.courseId));

  const lang = parseSurfaceLang(cookieStore.get(SURFACE_LANG_COOKIE)?.value);
  const m = matchCopy[lang];
  const q = quizCopy[lang];
  const attempt = typeof t === "string" && /^\d{1,3}$/.test(t) ? Number(t) : 0;
  const seed = `match:${data.courseId ?? "all"}:${new Date().toISOString().slice(0, 10)}:${attempt}`;
  const board = buildMatch(data.words, seed);
  if (!board) redirect(quizHref(data.courseId));

  return (
    <main className="grid-paper flex-1">
      <section>
        <div className={`${MATCH_COLUMN_CLASS} relative flex flex-col gap-8 pb-6 pt-5 lg:pt-6`}>
          <BandTopBar back={{ href: quizHref(data.courseId), label: q.title }} account={<AccountPill account={signedIn} lang={lang} />} />
          <div className={`${HERO_ENTER_CLASS} flex flex-col items-start gap-3`}>
            <span className={PAPER_PILL_HIGHLIGHT_CLASS}>{q.title}</span>
            <h1 className="text-balance font-display text-3xl font-extrabold leading-tight tracking-tight text-foreground sm:text-4xl">{m.title}</h1>
            <p className="max-w-xl text-base text-muted-foreground sm:text-lg">{m.lead}</p>
          </div>
        </div>
      </section>

      <div className={`${MATCH_COLUMN_CLASS} flex w-full flex-col gap-6 pb-12 pt-4 sm:pb-16`}>
        <MatchPlayer
          // A new filter or attempt is a new round: its state is the game in progress.
          key={`${data.courseId ?? "all"}:${attempt}`}
          board={board}
          text={m}
          hubHref={quizHref(data.courseId)}
          againHref={matchHref(data.courseId, attempt + 1)}
          studyHref={studyHref(data.courseId, true)}
        />
      </div>
    </main>
  );
}
