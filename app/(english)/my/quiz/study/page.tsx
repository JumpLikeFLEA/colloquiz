import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { parseSurfaceLang, SURFACE_LANG_COOKIE } from "@/lib/alliengll/surfaceLang";
import { QUIZ_PATH, quizHref, quizModeHref, studyHref } from "@/lib/quiz/href";
import { modeState } from "@/lib/quiz/modes";
import { studyDeck } from "@/lib/quiz/study";
import { getStudyData } from "@/lib/quizData";
import { getSignedInAccount } from "@/lib/signedInAccount";
// Direct path, not the lesson-player barrel (docs/decisions/0059).
import { LESSON_HEADER_COLUMN_CLASS } from "@/app/components/lesson-player/columnLayout";
import { AccountPill } from "../../../AccountPill";
import { BandTopBar } from "../../../BandTopBar";
import { HERO_ENTER_CLASS, PAPER_PILL_HIGHLIGHT_CLASS } from "../../../surfaceClasses";
import { quizCopy } from "../quizCopy";
import { StudyPlayer } from "./StudyPlayer";
import { studyCopy } from "./studyCopy";

export async function generateMetadata(): Promise<Metadata> {
  const lang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);
  return { title: studyCopy[lang].metaTitle, robots: { index: false } };
}

/**
 * VOC-008 (docs/decisions/0342), redesigned by VIS-011 (0348) — Study, flip cards in rounds: the
 * phrase with its lesson sentence, then the translation, a meaning and an example. The deck is the learner's words under
 * `?course=` that are still being learned (box 0), or every word with `?again=1`; its order is a
 * seeded shuffle keyed on the filter and the UTC day, so a reload carries on in the same sequence.
 * Signed out goes to /login?next=/my/quiz/study (proxy.ts covers `/my/*`; the redirect is the same
 * rule for a session that lapses). No words goes back to the hub's own redirect.
 */
export default async function StudyPage({ searchParams }: { searchParams: Promise<{ course?: string | string[]; again?: string | string[] }> }) {
  const { course, again } = await searchParams;
  const [data, signedIn, cookieStore] = await Promise.all([getStudyData(course), getSignedInAccount(), cookies()]);
  if (!data || !signedIn) redirect(`/login?${new URLSearchParams({ next: `${QUIZ_PATH}/study` }).toString()}`);
  if (data.total === 0) redirect(quizHref(data.courseId));

  const lang = parseSurfaceLang(cookieStore.get(SURFACE_LANG_COOKIE)?.value);
  const m = studyCopy[lang];
  const q = quizCopy[lang];
  const seed = `study:${data.courseId ?? "all"}:${new Date().toISOString().slice(0, 10)}`;
  const deck = studyDeck(data.words, { again: again === "1", seed });
  const test = modeState("test", data.distinct);

  return (
    <main className="grid-paper flex-1">
      <section>
        <div className={`${LESSON_HEADER_COLUMN_CLASS} relative flex flex-col gap-8 pb-6 pt-5 lg:pt-6`}>
          <BandTopBar back={{ href: quizHref(data.courseId), label: q.title }} account={<AccountPill account={signedIn} lang={lang} />} />
          <div className={`${HERO_ENTER_CLASS} flex flex-col items-start gap-3`}>
            <span className={PAPER_PILL_HIGHLIGHT_CLASS}>{q.title}</span>
            <h1 className="text-balance font-display text-3xl font-extrabold leading-tight tracking-tight text-foreground sm:text-4xl">{m.title}</h1>
            <p className="max-w-xl text-base text-muted-foreground sm:text-lg">{m.lead}</p>
          </div>
        </div>
      </section>

      <div className={`${LESSON_HEADER_COLUMN_CLASS} flex w-full flex-col gap-6 pb-12 pt-4 sm:pb-16`}>
        <StudyPlayer
          // A new filter or a new deck is a new player: its state is the round in progress.
          key={`${data.courseId ?? "all"}:${again === "1" ? "again" : "resume"}`}
          deck={deck}
          seed={seed}
          text={{
            flipHint: m.flipHint,
            flipLabel: m.flipLabel,
            sideBack: m.sideBack,
            learning: m.learning,
            know: m.know,
            round: m.round,
            position: m.position,
            saveFailed: m.saveFailed,
            roundDone: m.roundDone,
            stillLearning: m.stillLearning,
            startRound: m.startRound,
            doneTitle: m.doneTitle,
            doneLead: m.doneLead(data.total),
            studyAgain: m.studyAgain,
            takeTest: m.takeTest,
            backToQuiz: m.backToQuiz,
            progressLabel: m.progressLabel,
            play: m.play,
          }}
          hubHref={quizHref(data.courseId)}
          againHref={studyHref(data.courseId, true)}
          testHref={test.enabled ? quizModeHref("test", data.courseId) : null}
          resumeHref={studyHref(data.courseId)}
        />
      </div>
    </main>
  );
}
