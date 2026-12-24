"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { PlainImage } from "@/app/components/PlainImage";
import {
  answer,
  currentShowing,
  DOORS_TIMELINE,
  firstTry,
  flightOver,
  initialFlight,
  lookAgain,
  textStep,
  type Door,
  type Flight,
  type FlightState,
} from "@/lib/quiz/doors";
import { OUTLINE_CTA_CLASS } from "../../../surfaceClasses";
import type { DoorsStrings } from "./doorsCopy";

const fill = (t: string, v: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));

/**
 * The verdict with its word pair, each half in its own language, so a screen reader reads the
 * Russian translation with a Russian voice. Same single pass as `fill`: a word containing `{ru}`
 * is never substituted again, because only the template is split.
 */
function fillPair(t: string, en: string, ru: string): ReactNode {
  return t.split(/(\{en\}|\{ru\})/).map((part, i) =>
    part === "{en}" ? (
      <span key={i} lang="en">
        {en}
      </span>
    ) : part === "{ru}" ? (
      <span key={i} lang="ru">
        {ru}
      </span>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

type Phase = "off" | "ask" | "go" | "in" | "back";
type Say = { kind: "ask" } | { kind: "right" | "wrong"; en: string; ru: string };

const RAINBOW_BG = ["bg-rainbow-1", "bg-rainbow-2", "bg-rainbow-3", "bg-rainbow-4", "bg-rainbow-5", "bg-rainbow-6"];
const RAINBOW_STROKE = ["stroke-rainbow-1", "stroke-rainbow-2", "stroke-rainbow-3", "stroke-rainbow-4", "stroke-rainbow-5", "stroke-rainbow-6"];
const POSES = ["fly", "happy", "oops"] as const;
const POSE_SRC = (pose: (typeof POSES)[number]) => `/images/dino/doors/${pose}.webp`;
const CHECK_PATH = "M4 10.5l4 4 8-9";
const CROSS_PATH = "M4 4l12 12M16 4L4 16";
/** The cloud the doors stand on, and the cloud the word rides: the prototype's paths. */
const DOOR_CLOUD_PATH = "M30 62a24 24 0 010-46 34 34 0 0152-6 44 44 0 0176-2 36 36 0 0158 10 23 23 0 0114 44z";
const WORD_CLOUD_PATH = "M70 172a52 52 0 01-10-103 62 62 0 0194-37 74 74 0 01124 16 50 50 0 0144 40 43 43 0 01-10 84z";

/** The prototype's `wave()`: stroke `i` of the six, at time `t`, in the trail's 1400 x 240 viewBox. */
function wave(i: number, t: number): string {
  let d = "";
  for (let x = 0; x <= 1400; x += 35) {
    const e = Math.min(1, (1400 - x) / 420);
    const k = e * e * (3 - 2 * e);
    d += (x ? "L" : "M") + x + " " + (120 + k * 40 * Math.sin(x / 135 + t) + (i - 2.5) * (3.5 + 8.5 * k)).toFixed(1);
  }
  return d;
}

const TYPING_TARGET = "input, textarea, select, [contenteditable]:not([contenteditable='false'])";

/**
 * Dino Doors' player (docs/decisions/0357). The flight comes from the server (lib/quiz/doors.ts);
 * this holds only the game in progress, in memory. Every position of every phase is CSS read from
 * the scene's data attributes (app/globals.css, "Dino Doors scene"), so the server's first frame is
 * the client's. The two doors are native buttons, top then bottom, answering Enter, Space and the
 * keys 1 and 2; taps count only while the scene asks. The trail and the hills move in one
 * requestAnimationFrame loop that writes through refs, and does not run under reduced motion or on
 * the end screen. Nothing is stored: no Server Action, no box, no browser storage.
 */
export function DoorsPlayer({
  flight,
  text,
  sky,
  endArt,
  againHref,
  studyHref,
  hubHref,
}: {
  flight: Flight;
  text: DoorsStrings;
  sky: ReactNode;
  endArt: ReactNode;
  againHref: string;
  studyHref: string;
  hubHref: string;
}) {
  const [game, setGame] = useState<FlightState>(() => initialFlight(flight));
  const [phase, setPhase] = useState<Phase>("ask");
  const [to, setTo] = useState<Door>(0);
  const [open, setOpen] = useState<Door | null>(null);
  const [bad, setBad] = useState<Door | null>(null);
  const [say, setSay] = useState<Say>({ kind: "ask" });
  const phaseRef = useRef<Phase>("ask");
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const sceneRef = useRef<HTMLElement>(null);
  const trailRef = useRef<SVGGElement>(null);
  const endRef = useRef<HTMLHeadingElement>(null);
  const total = flight.words.length;
  const ended = flightOver(game);
  const showing = currentShowing(flight, game);

  const later = useCallback((ms: number, fn: () => void) => {
    timers.current.push(setTimeout(fn, ms));
  }, []);
  const enter = useCallback(
    (p: Phase) => {
      phaseRef.current = p;
      setPhase(p);
    },
    [],
  );

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  useEffect(() => {
    if (ended) endRef.current?.focus();
  }, [ended]);

  const pick = useCallback(
    (door: Door) => {
      if (phaseRef.current !== "ask" || !showing) return;
      const result = answer(flight, game, door);
      if (!result) return;
      const pair = { en: showing.word.phrase, ru: showing.word.translation };
      const T = DOORS_TIMELINE;
      const through = (d: Door) => {
        setTo(d);
        setOpen(d);
        enter("go");
      };
      const next = () => {
        setGame(result.state);
        setOpen(null);
        setBad(null);
        setSay({ kind: "ask" });
        enter("off");
        later(T.ask, () => enter("ask"));
      };
      if (result.right) {
        through(door);
        setSay({ kind: "right", ...pair });
        later(T.right.in, () => enter("in"));
        later(T.right.next, next);
        return;
      }
      setTo(door);
      enter("go");
      later(T.wrong.back, () => {
        setBad(door);
        setSay({ kind: "wrong", ...pair });
        enter("back");
      });
      later(T.wrong.through, () => through(showing.right));
      later(T.wrong.in, () => enter("in"));
      later(T.wrong.next, next);
    },
    [flight, game, showing, later, enter],
  );

  // Keys 1 and 2 pick the top and the bottom door; not with a modifier, on repeat, or while typing.
  const pickRef = useRef(pick);
  useEffect(() => {
    pickRef.current = pick;
  }, [pick]);
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
      if (e.target instanceof Element && e.target.closest(TYPING_TARGET)) return;
      if (e.key === "1") pickRef.current(0);
      else if (e.key === "2") pickRef.current(1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // The trail and the hills: one requestAnimationFrame loop, through refs, never through state.
  useEffect(() => {
    if (ended) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const far = sceneRef.current?.querySelector<SVGGElement>('[data-hill="far"]') ?? null;
    const near = sceneRef.current?.querySelector<SVGGElement>('[data-hill="near"]') ?? null;
    let raf = 0;
    let last = 0;
    let t = 0;
    let run = 0;
    function frame(now: number) {
      const dt = Math.min(50, now - (last || now));
      last = now;
      const p = phaseRef.current;
      const v = p === "go" || p === "in" ? 2.4 : p === "back" ? 0.2 : 1;
      t += dt * 0.0028 * v;
      run += dt * 0.045 * v;
      const paths = trailRef.current?.children;
      if (paths) for (let i = 0; i < paths.length; i++) paths[i].setAttribute("d", wave(i, t));
      far?.setAttribute("transform", `translate(${-((run * 0.4) % 1120)} 0)`);
      near?.setAttribute("transform", `translate(${-(run % 1120)} 0)`);
      raf = requestAnimationFrame(frame);
    }
    function start() {
      cancelAnimationFrame(raf);
      if (!calm.matches) raf = requestAnimationFrame(frame);
    }
    start();
    calm.addEventListener("change", start);
    return () => {
      cancelAnimationFrame(raf);
      calm.removeEventListener("change", start);
    };
  }, [ended]);

  const status = ended
    ? text.endStatus
    : say.kind === "ask"
      ? text.ask
      : fillPair(say.kind === "right" ? text.right : text.wrong, say.en, say.ru);
  const missed = lookAgain(flight, game);
  const k = firstTry(flight, game);
  const pose = phase === "back" ? "oops" : open !== null && (phase === "go" || phase === "in") ? "happy" : "fly";

  return (
    <div className="flex flex-col gap-3" data-doors={ended ? "end" : "player"}>
      {/* The status keeps two lines' height, so a long verdict does not push the scene (and the door
          under the learner's finger) down; only a translation near the 100-character limit adds more. */}
      <div className="flex flex-wrap items-start justify-between gap-x-5 gap-y-1.5 text-sm font-semibold text-muted-foreground sm:text-base">
        <p role="status" aria-live="polite" className="min-h-[2lh] min-w-0 flex-1 basis-64 break-words" data-doors="status">
          {!ended && say.kind === "ask" && showing && (
            <span className="sr-only" lang="en">
              {`${showing.word.phrase}. `}
            </span>
          )}
          <span data-doors="status-text">{status}</span>
        </p>
        <div className="flex h-[1lh] flex-none items-center gap-1.5" data-doors="progress">
          {flight.words.map((w, i) => (
            <span key={w.id} aria-hidden="true" className={`dd-progress-seg h-2.5 w-6.5 rounded-full ${i < game.done ? RAINBOW_BG[i % 6] : "bg-muted"}`} />
          ))}
          <span className="ml-2 whitespace-nowrap tabular-nums" data-doors="count">
            {fill(text.progress, { n: game.done, total })}
          </span>
        </div>
      </div>

      <section
        ref={sceneRef}
        aria-label={text.sceneLabel}
        className="dd-scene"
        data-phase={phase}
        data-to={to}
        data-open={open !== null ? "" : undefined}
        data-ended={ended ? "" : undefined}
      >
        {sky}
        {!ended && showing && (
          <>
            <div className="dd-doors">
              {([0, 1] as const).map((d) => {
                const label = showing.labels[d];
                return (
                  <Fragment key={d}>
                    {d === 1 && <span className="dd-doors-gap" aria-hidden="true" />}
                    <div className="dd-door" data-door={d} data-open={open === d ? "" : undefined} data-bad={bad === d ? "" : undefined}>
                      <svg aria-hidden="true" viewBox="0 0 260 70" className="dd-door-cloud">
                        <path className="fill-night-cloud" d={DOOR_CLOUD_PATH} />
                      </svg>
                      <button type="button" aria-disabled={phase !== "ask"} aria-keyshortcuts={d === 0 ? "1" : "2"} onClick={() => pick(d)}>
                        <span className="dd-leaf">
                          <span lang="ru" className="dd-label" data-size={textStep(label, "door")}>
                            {label}
                          </span>
                        </span>
                      </button>
                      <span className="dd-badge" aria-hidden="true" data-mark={open === d ? "check" : "cross"}>
                        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                          <path d={open === d ? CHECK_PATH : CROSS_PATH} />
                        </svg>
                      </span>
                    </div>
                  </Fragment>
                );
              })}
            </div>
            <div className="dd-dino" data-pose={pose} aria-hidden="true">
              <div className="dd-bob">
                <svg className="dd-trail" viewBox="0 0 1400 240">
                  <g ref={trailRef} fill="none" strokeWidth="12.5" strokeLinecap="round">
                    {RAINBOW_STROKE.map((c, i) => (
                      <path key={c} className={c} d={wave(i, 0)} />
                    ))}
                  </g>
                </svg>
                {POSES.map((p) => (
                  <PlainImage key={p} src={POSE_SRC(p)} alt="" width={720} height={480} unoptimized loading="eager" draggable={false} className={`dd-pose-${p}`} />
                ))}
              </div>
            </div>
            <div className="dd-cloud">
              <div className="dd-cloud-body">
                <svg aria-hidden="true" viewBox="0 0 380 190">
                  <path className="fill-night-white stroke-rainbow-6" strokeWidth="4" d={WORD_CLOUD_PATH} />
                </svg>
                <span className="dd-word-box">
                  <span lang="en" className="dd-word font-display font-extrabold" data-size={textStep(showing.word.phrase, "cloud")} data-doors="word">
                    {showing.word.phrase}
                  </span>
                </span>
              </div>
            </div>
          </>
        )}
        {ended && (
          <div className="dd-end" data-doors="end">
            {endArt}
            <h2 ref={endRef} tabIndex={-1} className="font-display font-extrabold tracking-tight outline-none">
              {text.endTitle}
            </h2>
            <p className="dd-end-text" data-doors="result">
              {missed.length > 0 ? fill(text.result, { k, total, words: missed.join(", ") }) : fill(text.resultAll, { total })}
            </p>
            <div className="dd-end-dino">
              <PlainImage src={POSE_SRC("happy")} alt="" width={720} height={480} unoptimized loading="eager" draggable={false} />
            </div>
            <Link href={againHref} prefetch={false} className="dd-again">
              {text.again}
            </Link>
          </div>
        )}
      </section>

      {ended && (
        <div className="mt-2 flex flex-wrap gap-3">
          <Link href={studyHref} prefetch={false} className={OUTLINE_CTA_CLASS}>
            {text.study}
          </Link>
          <Link href={hubHref} prefetch={false} className={OUTLINE_CTA_CLASS}>
            {text.back}
          </Link>
        </div>
      )}
    </div>
  );
}
