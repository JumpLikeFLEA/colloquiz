import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { parseSurfaceLang, SURFACE_LANG_COOKIE } from "@/lib/alliengll/surfaceLang";
import { buildFlight } from "@/lib/quiz/doors";
import { doorsHref, QUIZ_PATH, quizHref, studyHref } from "@/lib/quiz/href";
import { QUIZ_MIN } from "@/lib/quiz/modes";
import { getDoorsData } from "@/lib/quizData";
import { getSignedInAccount } from "@/lib/signedInAccount";
import { AccountPill } from "../../../AccountPill";
import { BandTopBar } from "../../../BandTopBar";
import { HERO_ENTER_CLASS, PAPER_PILL_HIGHLIGHT_CLASS } from "../../../surfaceClasses";
import { quizCopy } from "../quizCopy";
import { DoorsEndArt } from "./DoorsEndArt";
import { DoorsPlayer } from "./DoorsPlayer";
import { DoorsSky } from "./DoorsSky";
import { doorsCopy } from "./doorsCopy";

export async function generateMetadata(): Promise<Metadata> {
  const lang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);
  return { title: doorsCopy[lang].metaTitle, robots: { index: false } };
}

/** One column at every width, so the scene is 2:1 from 641px as the prototype draws it (0357). */
const DOORS_COLUMN_CLASS = "mx-auto max-w-5xl px-4";

/**
 * Dino Doors (docs/decisions/0357) — the Quiz's fourth mode: six of the learner's words under
 * `?course=`, one at a time on a cloud, flown through the door with the right translation. Built by
 * lib/quiz/doors.ts from a seed (the filter, the UTC day and the attempt `?t=`, so a reload gives the
 * same flight and "Fly again" a new one). No timer and no score kept; nothing is stored and no box
 * moves. Signed out goes to /login; under six distinct translations goes back to the hub, which says
 * why. The sky and the end art are Server Components handed to the player, so their markup is HTML,
 * not script.
 */
export default async function DoorsPage({ searchParams }: { searchParams: Promise<{ course?: string | string[]; t?: string | string[] }> }) {
  const { course, t } = await searchParams;
  const [data, signedIn, cookieStore] = await Promise.all([getDoorsData(course), getSignedInAccount(), cookies()]);
  if (!data || !signedIn) redirect(`/login?${new URLSearchParams({ next: `${QUIZ_PATH}/doors` }).toString()}`);
  if (data.distinct < QUIZ_MIN.doors) redirect(quizHref(data.courseId));

  const lang = parseSurfaceLang(cookieStore.get(SURFACE_LANG_COOKIE)?.value);
  const d = doorsCopy[lang];
  const q = quizCopy[lang];
  const attempt = typeof t === "string" && /^\d{1,3}$/.test(t) ? Number(t) : 0;
  const seed = `doors:${data.courseId ?? "all"}:${new Date().toISOString().slice(0, 10)}:${attempt}`;
  const flight = buildFlight(data.words, seed);
  if (!flight) redirect(quizHref(data.courseId));

  return (
    <main className="grid-paper flex-1">
      <section>
        <div className={`${DOORS_COLUMN_CLASS} relative flex flex-col gap-8 pb-6 pt-5 lg:pt-6`}>
          <BandTopBar back={{ href: quizHref(data.courseId), label: q.title }} account={<AccountPill account={signedIn} lang={lang} />} />
          <div className={`${HERO_ENTER_CLASS} flex flex-col items-start gap-3`}>
            <span className={PAPER_PILL_HIGHLIGHT_CLASS}>{q.title}</span>
            <h1 className="text-balance font-display text-3xl font-extrabold leading-tight tracking-tight text-foreground sm:text-4xl">{d.title}</h1>
            <p className="max-w-xl text-base text-muted-foreground sm:text-lg">{d.lead}</p>
          </div>
        </div>
      </section>

      <div className={`${DOORS_COLUMN_CLASS} flex w-full flex-col gap-6 pb-12 pt-4 sm:pb-16`}>
        <DoorsPlayer
          // A new filter or attempt is a new flight: its state is the game in progress.
          key={`${data.courseId ?? "all"}:${attempt}`}
          flight={flight}
          text={d}
          sky={<DoorsSky />}
          endArt={<DoorsEndArt />}
          againHref={doorsHref(data.courseId, attempt + 1)}
          studyHref={studyHref(data.courseId, true)}
          hubHref={quizHref(data.courseId)}
        />
      </div>
    </main>
  );
}
