import Link from "next/link";
import { Lock, Mic } from "lucide-react";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { OUTLINE_CTA_CLASS } from "../surfaceClasses";
import { MY_BLOCK_CLASS } from "./MainBlock";
import { myCopy } from "./myCopy";
import { quizCopy } from "./quiz/quizCopy";

/** The record button's ring: six arcs of the owner's mockup (docs/design/my-learning/Learning.dc.html). */
const ARCS = [
  "M42.9 9.6A41 41 0 0 1 77.4 19.5",
  "M76.4 18.6A41 41 0 0 1 91.0 51.4",
  "M91.0 50.0A41 41 0 0 1 75.2 82.3",
  "M76.4 81.4A41 41 0 0 1 41.5 90.1",
  "M42.9 90.4A41 41 0 0 1 13.8 69.2",
  "M14.5 70.5A41 41 0 0 1 11.5 36.0",
];
const RAINBOW_STROKE = ["stroke-rainbow-1", "stroke-rainbow-2", "stroke-rainbow-3", "stroke-rainbow-4", "stroke-rainbow-5", "stroke-rainbow-6"];
const RAINBOW_BG = ["bg-rainbow-1", "bg-rainbow-2", "bg-rainbow-3", "bg-rainbow-4", "bg-rainbow-5", "bg-rainbow-6"];
/** The sound bars' heights in px, left of the button; the right side mirrors them. */
const BARS = [12, 22, 38, 64, 30, 52, 78, 40, 60, 34, 18];

function Bars({ side, locked }: { side: "left" | "right"; locked: boolean }) {
  const heights = side === "left" ? BARS : [...BARS].reverse();
  return (
    <span className={`flex h-20 min-w-0 flex-1 items-center gap-1.5 overflow-hidden ${side === "left" ? "justify-end" : "justify-start"}`}>
      {heights.map((h, i) => {
        // Two colours per side in the mockup's order: left 1-3, right 4-6.
        const colour = Math.min(2, Math.floor((i * 3) / heights.length)) + (side === "left" ? 0 : 3);
        return <span key={i} style={{ height: h }} className={`w-1.5 flex-none rounded-full ${locked ? "bg-muted-foreground/40" : RAINBOW_BG[colour]}`} />;
      })}
    </span>
  );
}

/** The record visual: a ring of six arcs, a centre, a microphone (open) or a lock (locked). Decorative. */
function RecordVisual({ locked }: { locked: boolean }) {
  return (
    <div aria-hidden="true" data-my-art="record" className="mx-auto flex w-full max-w-[420px] flex-[1_1_260px] items-center gap-3.5">
      <Bars side="left" locked={locked} />
      <span className={`relative flex size-[132px] flex-none items-center justify-center rounded-full ${locked ? "bg-card" : "bg-night-white"}`}>
        <svg viewBox="0 0 100 100" className="absolute inset-0 size-full">
          <g fill="none" strokeWidth="8">
            {ARCS.map((d, i) => (
              <path key={d} d={d} className={locked ? "stroke-muted-foreground/40" : RAINBOW_STROKE[i]} />
            ))}
          </g>
          <circle cx="50" cy="50" r="26" className={locked ? "fill-muted-foreground" : "fill-destructive-text"} />
        </svg>
        {locked ? <Lock className="relative size-9 text-card" strokeWidth={2.5} /> : <Mic className="relative size-9 text-night-white" strokeWidth={2.5} />}
      </span>
      <Bars side="right" locked={locked} />
    </div>
  );
}

/**
 * Keep Talking on /my (docs/decisions/0362). The game itself is a later run, so neither look links to
 * it and neither checks access: there is no route.
 * - Open, for a learner with a purchased course: full width, `night-sky` with `night-text`, and a
 *   "Coming soon" label where "Start talking" will go. Nothing in it is a link or a button.
 * - Locked, for everyone else: the same layout in `muted` with a `muted-foreground` outline, two
 *   pills, a grey ring with a lock, and "Choose a course" to the catalogue, its only link.
 */
export function KeepTalking({ lang, open }: { lang: SurfaceLang; open: boolean }) {
  const m = myCopy[lang];
  const soon = quizCopy[lang].comingSoon;
  const pill = "inline-flex items-center rounded-full border-2 px-3 py-1 text-xs font-semibold";

  if (open) {
    return (
      <section data-my="keep-talking" data-keep-talking="open" className={`${MY_BLOCK_CLASS} flex flex-wrap-reverse items-center gap-x-10 gap-y-6 bg-night-sky p-5 sm:px-8 sm:py-7`}>
        <div className="flex min-w-0 flex-[1_1_320px] flex-col items-start gap-3">
          <h2 lang="en" className="font-display text-2xl font-extrabold leading-tight tracking-tight text-night-white">
            Keep Talking
          </h2>
          <p className="max-w-md text-base text-night-text sm:text-lg">{m.keepTalkingText}</p>
          <span className={`${pill} mt-1 border-ink bg-highlight text-highlight-foreground`}>{soon}</span>
        </div>
        <RecordVisual locked={false} />
      </section>
    );
  }

  return (
    <section
      data-my="keep-talking"
      data-keep-talking="locked"
      className="flex flex-wrap-reverse items-center gap-x-10 gap-y-6 rounded-[20px] border-2 border-muted-foreground bg-muted p-5 sm:px-8 sm:py-7"
    >
      <div className="flex min-w-0 flex-[1_1_320px] flex-col items-start gap-3">
        <div className="flex flex-wrap gap-2">
          <span className={`${pill} border-muted-foreground bg-card text-muted-foreground`}>{soon}</span>
          <span className={`${pill} border-muted-foreground bg-card text-muted-foreground`}>{m.keepTalkingOpensWith}</span>
        </div>
        <h2 lang="en" className="font-display text-2xl font-extrabold leading-tight tracking-tight text-muted-foreground">
          Keep Talking
        </h2>
        <p data-my-locked-text className="max-w-md text-base text-muted-foreground sm:text-lg">
          {m.keepTalkingLockedText}
        </p>
        <Link href="/courses" className={`${OUTLINE_CTA_CLASS} mt-1`}>
          {m.chooseCourse}
        </Link>
      </div>
      <RecordVisual locked />
    </section>
  );
}
