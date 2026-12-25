import Link from "next/link";
import { ArrowLeftRight, CircleHelp, DoorOpen, Layers } from "lucide-react";
import type { ComponentType } from "react";
import { PlainImage } from "@/app/components/PlainImage";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { QUIZ_PATH, quizModeHref } from "@/lib/quiz/href";
import { QUIZ_MIN, QUIZ_MODES, type QuizMode } from "@/lib/quiz/modes";
import { OFFSET_CTA_CLASS } from "../surfaceClasses";
import { FLOAT_CLASS } from "./FlyingDino";
import { MY_BLOCK_CLASS } from "./MainBlock";
import { myCopy } from "./myCopy";
import { DoorsSky } from "./quiz/doors/DoorsSky";
import { quizCopy } from "./quiz/quizCopy";

const ICON: Record<QuizMode, ComponentType<{ className?: string; "aria-hidden"?: boolean }>> = {
  study: Layers,
  test: CircleHelp,
  match: ArrowLeftRight,
  doors: DoorOpen,
};
/** Dino Doors' word cloud (DoorsPlayer.tsx, the prototype's path). */
const WORD_CLOUD_PATH = "M70 172a52 52 0 01-10-103 62 62 0 0194-37 74 74 0 01124 16 50 50 0 0144 40 43 43 0 01-10 84z";

/** A mode's link: the mode itself once the playable words meet its minimum (QUIZ_MIN), else the hub, which says why. */
export function quizModeLink(mode: QuizMode, words: number): string {
  return words >= QUIZ_MIN[mode] ? quizModeHref(mode, null) : QUIZ_PATH;
}

/**
 * The Quiz block on /my (docs/decisions/0362): a card block with Dino Doors' night sky in an
 * outlined frame (theme-invariant night tokens), the floating dino in it, or, when the main block is
 * New (the dino is already there), a `night-white` cloud with a `rainbow-6` stroke and the word
 * "hello". Four mode links (2×2, `brand-subtle-hover`) and "Open the Quiz". The count is the
 * learner's playable words (`my_vocabulary(p_quiz => true)`'s total, 0341 Decision 2). With none, the
 * existing invitation and nothing to open; the six ready-made words are a later run.
 */
export function QuizBlock({ lang, words, cloud }: { lang: SurfaceLang; words: number; cloud: boolean }) {
  const m = myCopy[lang];
  const q = quizCopy[lang];
  return (
    <section data-my="quiz" data-quiz-words={words} className={`${MY_BLOCK_CLASS} flex flex-col gap-4 bg-card p-5 sm:p-6`}>
      <div>
        <h2 lang="en" className="font-display text-2xl font-extrabold leading-tight tracking-tight text-foreground">
          Quiz
        </h2>
        <p className="mt-2 text-base text-muted-foreground">{words === 0 ? q.emptyBody : m.quizLine(words)}</p>
      </div>
      <div aria-hidden="true" data-my-art={cloud ? "cloud" : "sky"} className="relative min-h-[170px] flex-1 overflow-hidden rounded-2xl border-2 border-ink bg-night-sky">
        <DoorsSky />
        {cloud ? (
          <div className={`absolute left-1/2 top-1/2 w-[58%] max-w-[260px] -translate-x-1/2 -translate-y-1/2`}>
            <div className={`relative ${FLOAT_CLASS}`}>
              <svg viewBox="0 0 380 190" className="block w-full">
                <path className="fill-night-white stroke-rainbow-6" strokeWidth="4" d={WORD_CLOUD_PATH} />
              </svg>
              <span lang="en" className="absolute inset-0 flex items-center justify-center pt-[6%] font-display text-2xl font-extrabold text-highlight-foreground">
                hello
              </span>
            </div>
          </div>
        ) : (
          <div data-my-float className={`absolute left-[3%] top-[30%] w-[41%] ${FLOAT_CLASS}`}>
            <PlainImage src="/images/dino/doors/fly.webp" alt="" width={720} height={480} unoptimized className="h-auto w-full" draggable={false} />
          </div>
        )}
      </div>
      {words > 0 && (
        <>
          <ul className="grid grid-cols-2 gap-2.5" data-my-quiz-modes>
            {QUIZ_MODES.map((mode) => {
              const Icon = ICON[mode];
              return (
                <li key={mode} className="min-w-0">
                  <Link
                    href={quizModeLink(mode, words)}
                    prefetch={false}
                    data-quiz-mode={mode}
                    className="flex min-h-13 w-full items-center gap-2.5 rounded-xl border-2 border-ink bg-brand-subtle-hover px-3 text-sm font-semibold text-foreground outline-none transition-colors hover:bg-brand-subtle focus-visible:ring-2 focus-visible:ring-brand sm:text-base"
                  >
                    <Icon className="size-5 flex-none" aria-hidden />
                    <span lang="en" className="min-w-0 break-words">
                      {q.modes[mode].title}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <Link href={QUIZ_PATH} prefetch={false} className={`${OFFSET_CTA_CLASS} self-start`}>
            {m.openQuiz}
          </Link>
        </>
      )}
    </section>
  );
}
