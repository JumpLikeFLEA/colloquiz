"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FocusEvent, type ReactNode } from "react";
import Link from "next/link";
import { Pause, Play } from "lucide-react";

/**
 * The interactive half of the landing's courses block (docs/decisions/0277, step 6): the phrase
 * chips, the dino as a "Next phrase" button, the bubble and the course card, with the rotation.
 * `CoursesStage` (a Server Component) renders it with the drawing, the cards and the strings as
 * props, so the only client code is this file: the dinosaur and every `CourseCard` arrive
 * as server-rendered markup.
 *
 * Rotation (WCAG 2.2.2): a new phrase every 7 s (owner, 2026-12-02: 4.2 s left ~3 s to read once the
 * card had risen), paused while the pointer is over the block or
 * focus is inside it, and stopped by the Pause button. Under prefers-reduced-motion nothing
 * rotates until the visitor presses Play. The bubble's live region is "off" while the block turns
 * by itself and "polite" otherwise, so a screen reader hears only the phrases the visitor asked
 * for. The pupil follows the pointer on a computer only (a fine pointer that hovers) with motion
 * allowed, one update per animation frame, written to the element without a React render: the eye
 * is all black, so its glints turn toward the pointer (docs/decisions/0303).
 *
 * The secret (step 7, docs/decisions/0278): three presses of the dino within 2.5 s show a yellow
 * link to the game at /dino under the stage, as in the prototype. Keyboard presses count (they
 * are clicks on the button). It is announced through a polite live region and stays for the visit.
 */

export type StagePhrase = { id: string; text: string; chip: string; courseSlug: string };

const TURN_MS = 7000;
/** At rest the big glint sits this many degrees above the horizontal, up and to the right. */
const GLINT_DEG = 48;
const SECRET_PRESSES = 3;
const SECRET_WINDOW_MS = 2500;
const REDUCE_QUERY = "(prefers-reduced-motion: reduce)";
const FINE_POINTER_QUERY = "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)";

function subscribeReduce(onChange: () => void): () => void {
  const q = window.matchMedia(REDUCE_QUERY);
  q.addEventListener("change", onChange);
  return () => q.removeEventListener("change", onChange);
}

export function DinoStage({
  phrases,
  chipCount,
  cards,
  dino,
  labels,
}: {
  phrases: StagePhrase[];
  /** The first `chipCount` phrases of the rotation are the chips. */
  chipCount: number;
  /** Each course's server-rendered `CourseCard`, by slug. */
  cards: Record<string, ReactNode>;
  /** The server-rendered `DinoTalker`. */
  dino: ReactNode;
  labels: {
    chips: string;
    next: string;
    hint: string;
    pause: string;
    play: string;
    um: string;
    before: string;
    teaches: string;
    secret: string;
  };
}) {
  const [index, setIndex] = useState(0);
  const [turn, setTurn] = useState(0);
  const [choice, setChoice] = useState<"play" | "pause" | null>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const reduced = useSyncExternalStore(
    subscribeReduce,
    () => window.matchMedia(REDUCE_QUERY).matches,
    () => true,
  );
  const playing = choice === "play" || (choice === null && !reduced);
  const turning = playing && !hovered && !focused && phrases.length > 1;
  const dinoRef = useRef<HTMLButtonElement>(null);
  const presses = useRef<number[]>([]);
  const [secret, setSecret] = useState(false);

  // The click's own timestamp (ms since the page loaded), not Date.now(): the gap is what counts.
  const pressDino = (now: number) => {
    presses.current = [...presses.current.filter((at) => now - at < SECRET_WINDOW_MS), now];
    if (presses.current.length >= SECRET_PRESSES) setSecret(true);
    show((index + 1) % phrases.length);
  };

  const show = (next: number) => {
    setIndex(next);
    setTurn((t) => t + 1);
  };

  useEffect(() => {
    if (!turning) return;
    const timer = window.setTimeout(() => {
      setIndex((i) => (i + 1) % phrases.length);
      setTurn((t) => t + 1);
    }, TURN_MS);
    return () => window.clearTimeout(timer);
  }, [turning, index, phrases.length]);

  useEffect(() => {
    const query = window.matchMedia(FINE_POINTER_QUERY);
    let frame = 0;
    let last: PointerEvent | null = null;
    const move = (e: PointerEvent) => {
      last = e;
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const pupil = dinoRef.current?.querySelector<SVGElement>(".dino-pupil");
        const r = pupil?.parentElement?.getBoundingClientRect();
        if (!pupil || !r || !last) return;
        const angle = Math.atan2(last.clientY - (r.top + r.height / 2), last.clientX - (r.left + r.width / 2));
        pupil.style.transform = `rotate(${((angle * 180) / Math.PI + GLINT_DEG).toFixed(1)}deg)`;
      });
    };
    const attach = () => {
      window.removeEventListener("pointermove", move);
      if (query.matches) window.addEventListener("pointermove", move, { passive: true });
      else dinoRef.current?.querySelector<SVGElement>(".dino-pupil")?.style.removeProperty("transform");
    };
    attach();
    query.addEventListener("change", attach);
    return () => {
      query.removeEventListener("change", attach);
      window.removeEventListener("pointermove", move);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  const onBlur = (e: FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
  };

  const current = phrases[index];
  const animate = turn > 0;

  return (
    <div
      className="flex flex-col gap-6"
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") setHovered(true);
      }}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={onBlur}
    >
      <ul aria-label={labels.chips} className="flex flex-wrap gap-2">
        {phrases.slice(0, chipCount).map((p, i) => (
          <li key={p.id}>
            <button
              type="button"
              lang="en"
              aria-pressed={i === index}
              onClick={() => show(i)}
              className={`inline-flex min-h-11 items-center rounded-full border-2 px-4 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-paper motion-reduce:transition-none ${
                i === index ? "border-brand bg-brand text-white" : "border-ink bg-card text-foreground hover:bg-brand-subtle"
              }`}
            >
              {p.chip}
            </button>
          </li>
        ))}
      </ul>

      <div
        data-paper-quiet
        data-flash={animate ? (turn % 2 ? "a" : "b") : undefined}
        className="dino-stage flex flex-col gap-4 lg:flex-row lg:items-end lg:gap-7 lg:border-b-[3px] lg:border-dashed lg:border-ink"
      >
        <div className="relative h-80 w-[22.5rem] max-w-full flex-none border-b-[3px] border-dashed border-ink lg:border-b-0">
          <div aria-hidden="true" className="absolute bottom-[112px] left-0 flex -rotate-6 flex-col items-start gap-0.5">
            <span className="rounded-full border-2 border-muted-foreground px-3 py-0.5 font-accent text-lg text-muted-foreground line-through">
              {labels.um}
            </span>
            <span className="pl-2.5 font-accent text-base text-muted-foreground">{labels.before}</span>
          </div>

          {phrases.length > 1 && (
            <button
              type="button"
              onClick={() => setChoice(playing ? "pause" : "play")}
              aria-label={playing ? labels.pause : labels.play}
              className="absolute right-0 top-0 flex size-11 items-center justify-center rounded-full border-2 border-ink bg-card text-foreground outline-none hover:bg-brand-subtle focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
            >
              {playing ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
            </button>
          )}

          <div aria-live={turning ? "off" : "polite"} className="absolute bottom-[134px] left-28 max-w-[min(15rem,calc(100%-7rem))]">
            <p
              key={current.id}
              lang="en"
              className={`${animate ? "dino-say " : ""}break-words rounded-[18px_18px_18px_4px] border-2 border-ink bg-card px-4 py-3 font-display text-base font-extrabold leading-tight text-foreground shadow-[4px_4px_0_0_var(--brand)] sm:text-lg`}
            >
              {current.text}
            </p>
          </div>

          <button
            ref={dinoRef}
            type="button"
            onClick={(e) => pressDino(e.timeStamp)}
            aria-label={labels.next}
            className="dino-button absolute bottom-0 left-0 w-[150px] cursor-pointer rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
          >
            <span aria-hidden="true" className="dino-hint absolute bottom-1.5 left-[150px] whitespace-nowrap font-accent text-lg font-bold text-brand-text">
              {labels.hint}
            </span>
            <div className="dino-body">{dino}</div>
          </button>
        </div>

        <div aria-hidden="true" className="flex items-center gap-2 self-start font-accent text-xl font-bold text-brand-text lg:mb-8 lg:flex-col lg:gap-1 lg:self-center">
          <span>{labels.teaches}</span>
          <svg width="70" height="20" viewBox="0 0 70 20" fill="none" className="hidden stroke-brand-text lg:block" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 12 C20 4 40 16 62 9" />
            <path d="M54 3 L63 9 L55 16" />
          </svg>
          <svg width="20" height="36" viewBox="0 0 20 36" fill="none" className="stroke-brand-text lg:hidden" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
            <path d="M10 3 C4 12 16 20 10 31" />
            <path d="M4 25 L10 32 L16 25" />
          </svg>
        </div>

        {/* Every card sits in one grid cell, the others invisible and inert, so the stage is as tall
            as the tallest card and the page under it never moves when the card changes. */}
        <div className="grid min-w-0 flex-1 lg:mb-7 lg:max-w-[27.5rem]">
          {Object.entries(cards).map(([slug, card]) => {
            const shown = slug === current.courseSlug;
            return (
              <div
                key={slug}
                aria-hidden={shown ? undefined : true}
                inert={!shown}
                className={`[grid-area:1/1] *:h-full ${shown ? (animate ? "dino-card" : "") : "invisible"}`}
              >
                {card}
              </div>
            );
          })}
        </div>
      </div>

      {/* Empty, the -mt-6 cancels the column's gap; shown, the pill sits 0.5rem closer to the stage. */}
      <div aria-live="polite" className={secret ? "-mt-2" : "-mt-6"}>
        {secret && (
          <Link
            href="/dino"
            className="dino-secret inline-flex min-h-11 items-center rounded-full border-2 border-ink bg-highlight px-4 font-accent text-xl font-bold text-highlight-foreground shadow-[3px_3px_0_0_var(--ink)] outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
          >
            {labels.secret}
          </Link>
        )}
      </div>
    </div>
  );
}
