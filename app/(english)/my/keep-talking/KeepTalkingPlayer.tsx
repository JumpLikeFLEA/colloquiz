"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { PlainImage } from "@/app/components/PlainImage";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { drawWords } from "@/lib/keepTalking/bonusWords";
import type { KeepTalkingStrings } from "@/lib/keepTalking/copy";
import { fillN } from "@/lib/keepTalking/facts";
import {
  clock,
  dinoBox,
  dinoTilt,
  hillShift,
  hillSpeed,
  idleStep,
  MAX_TICKS,
  onlySilence,
  rms,
  scenePaths,
  START_POINT,
  startTake,
  takeSeconds,
  takeTick,
  THINK_SECONDS,
  TICK_MS,
  TICKS_PER_SECOND,
  TRAIL_TICKS,
  type FlightPoint,
  type TakeState,
} from "@/lib/keepTalking/flight";
import { initialLevel, isKtLevel, KT_LEVELS, KT_LONG_QUESTION, type KtLevel, type KtQuestion } from "@/lib/keepTalking/levels";
import { EMPTY_LEVEL_PROGRESS, pickQuestion } from "@/lib/keepTalking/picker";
import { knownQuestions, loadProgress, progressKey, saveProgress, type KtProgress } from "@/lib/keepTalking/progressStore";
// Not ./recorder: it imports ./recording and the schema library (docs/decisions/0366, "Measured").
import { pickRecorderMimeType, recorderSupport, VOICE_RECORDER_BITS_PER_SECOND } from "@/lib/voice/recorderMime";
import { TakeResult, type Take } from "./TakeResult";

type Phase = "start" | "spin" | "think" | "rec" | "done";
type Notice = "noMic" | "unsupported" | "silence" | null;

/** The mock-up's spin: 11 steps of 100 ms, other questions of the level flicking through the cloud. */
const SPIN_STEPS = 11;
const SPIN_MS = 100;
const STEP_S = TICK_MS / 1000;
const POSES = ["fly", "happy"] as const;
const RAINBOW_FILL = ["fill-rainbow-1", "fill-rainbow-2", "fill-rainbow-3", "fill-rainbow-4", "fill-rainbow-5", "fill-rainbow-6"];
/** The cloud the question rides: the mock-up's path, stretched to 2:1 as the mock-up draws it. */
const CLOUD_PATH = "M70 172a52 52 0 01-10-103 62 62 0 0194-37 74 74 0 01124 16 50 50 0 0144 40 43 43 0 01-10 84z";
const CALM = "(prefers-reduced-motion: reduce)";
const NARROW = "(max-width: 640px)";

const BUTTON_CLASS =
  "inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-2xl border-2 border-ink bg-card px-[22px] font-bold text-foreground outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-default disabled:opacity-70 max-sm:flex-auto max-sm:px-3.5";
const MAIN_BUTTON_CLASS =
  "inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-2xl border-2 border-brand bg-brand px-[22px] font-bold text-white outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-card max-sm:flex-auto max-sm:px-3.5";
const ROW_CLASS = "flex flex-wrap items-center gap-3 max-sm:w-full";

/** The flight between ticks: the dino's pair, the trail behind it (newest first), the clocks. */
type Engine = { flight: FlightPoint; history: FlightPoint[]; clock: number; acc: number; run: number; lastTickAt: number };

/** A recording in progress. */
type Recording = {
  stream: MediaStream;
  ctx: AudioContext;
  analyser: AnalyserNode;
  buf: Float32Array<ArrayBuffer>;
  recorder: MediaRecorder;
  chunks: Blob[];
  mime: string | null;
  take: TakeState;
  startedAt: number;
  timer: ReturnType<typeof setInterval>;
};

function firstHistory(): FlightPoint[] {
  // The mock-up's resting trail: a gentle wave at a steady width.
  return Array.from({ length: TRAIL_TICKS }, (_, i) => ({ h: 0.62 + 0.14 * Math.sin(-i * 0.065), w: 0.75 }));
}

function pushHistory(e: Engine, p: FlightPoint) {
  e.history.unshift(p);
  if (e.history.length > TRAIL_TICKS) e.history.pop();
}

function safeStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function subscribeStorage(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function readSavedLevel(userId: string): KtLevel | null {
  try {
    const raw = window.localStorage.getItem(progressKey(userId));
    const level: unknown = raw ? (JSON.parse(raw) as { level?: unknown })?.level : null;
    return isKtLevel(level) ? level : null;
  } catch {
    return null;
  }
}

function stopRecording(r: Recording) {
  clearInterval(r.timer);
  r.stream.getTracks().forEach((t) => t.stop());
  r.ctx.close().catch(() => {});
}

/**
 * Keep Talking's player (docs/decisions/0366): the level row, the night scene and the panel under
 * it. The states are the mock-up's `start`, `spin`, `think`, `rec` and `done`. Nothing leaves the
 * device: a take is a blob URL in this page's memory, gone when the page is left; the used
 * questions and the level are in localStorage per user (lib/keepTalking/progressStore).
 *
 * The microphone is asked for on the first "Start talking", never on load. While recording, an
 * AnalyserNode is read 20 times a second (a setInterval driven by the wall clock) and each reading
 * goes through lib/keepTalking/flight; the scene is drawn in one requestAnimationFrame loop through
 * refs, never through state. Not keyed on the language, so the EN/RU switch keeps the round, the
 * takes and a recording in progress.
 */
export function KeepTalkingPlayer({
  userId,
  questions,
  words: wordPool,
  courseLevel,
  lang,
  text,
  unsupported,
  sky,
}: {
  userId: string;
  questions: readonly KtQuestion[];
  words: readonly string[];
  courseLevel: string | null;
  lang: SurfaceLang;
  text: KeepTalkingStrings;
  unsupported: string;
  sky: ReactNode;
}) {
  const getSaved = useCallback(() => readSavedLevel(userId), [userId]);
  const savedLevel = useSyncExternalStore(subscribeStorage, getSaved, () => null);
  const [chosen, setChosen] = useState<KtLevel | null>(null);
  const level = chosen ?? initialLevel(savedLevel, courseLevel);

  const [phase, setPhaseState] = useState<Phase>("start");
  const [question, setQuestion] = useState<KtQuestion | null>(null);
  const [flick, setFlick] = useState<string | null>(null);
  const [words, setWords] = useState<string[]>([]);
  const [takes, setTakesState] = useState<Take[]>([]);
  const [notice, setNotice] = useState<Notice>(null);
  const [thinkLeft, setThinkLeft] = useState(THINK_SECONDS);
  const [recSeconds, setRecSeconds] = useState(0);
  const [opening, setOpening] = useState(false);
  const [announce, setAnnounce] = useState("");

  const phaseRef = useRef<Phase>("start");
  const takesRef = useRef<Take[]>([]);
  const takeId = useRef(0);
  const progressRef = useRef<KtProgress | null>(null);
  const recRef = useRef<Recording | null>(null);
  const spinTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const thinkStart = useRef(0);
  const focusNext = useRef<Phase | null>(null);
  const mounted = useRef(true);
  const engine = useRef<Engine | null>(null);
  const sceneRef = useRef<HTMLElement>(null);
  const dinoRef = useRef<HTMLDivElement>(null);
  const ribbonRef = useRef<SVGSVGElement>(null);
  const fillRef = useRef<HTMLElement>(null);
  const spinRef = useRef<HTMLButtonElement>(null);
  const startRef = useRef<HTMLButtonElement>(null);
  const finishRef = useRef<HTMLButtonElement>(null);
  const againRef = useRef<HTMLButtonElement>(null);
  const textRef = useRef(text);
  useEffect(() => {
    textRef.current = text;
  }, [text]);

  const known = useMemo(() => knownQuestions(questions), [questions]);
  const pools = useMemo(() => {
    const by = new Map<KtLevel, KtQuestion[]>(KT_LEVELS.map((l) => [l, []]));
    for (const q of questions) by.get(q.level)?.push(q);
    return by;
  }, [questions]);

  const setPhase = useCallback((p: Phase, focus = false) => {
    phaseRef.current = p;
    if (focus) focusNext.current = p;
    setPhaseState(p);
  }, []);

  const setTakes = useCallback((next: Take[]) => {
    for (const t of takesRef.current) if (!next.includes(t)) URL.revokeObjectURL(t.url);
    takesRef.current = next;
    setTakesState(next);
  }, []);

  const progress = useCallback((): KtProgress => {
    progressRef.current ??= loadProgress(safeStorage(), userId, known);
    return progressRef.current;
  }, [userId, known]);

  const storeProgress = useCallback(
    (p: KtProgress) => {
      progressRef.current = p;
      // A store that throws leaves the list in memory only (progressStore).
      saveProgress(safeStorage(), userId, p);
    },
    [userId],
  );

  const restartThinking = useCallback((left: number) => {
    thinkStart.current = performance.now() - (THINK_SECONDS - left) * 1000;
    setThinkLeft(left);
  }, []);

  // Mount and unmount: nothing records or plays once the page is left.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (spinTimer.current) clearInterval(spinTimer.current);
      if (recRef.current) stopRecording(recRef.current);
      recRef.current = null;
      takesRef.current.forEach((t) => URL.revokeObjectURL(t.url));
    };
  }, []);

  // Focus moves to each state's main button: "Start talking", then "Finish", then "Say it again, better".
  useEffect(() => {
    const f = focusNext.current;
    if (!f) return;
    focusNext.current = null;
    const target = f === "think" ? startRef : f === "rec" ? finishRef : f === "done" ? againRef : f === "start" ? spinRef : null;
    target?.current?.focus({ preventScroll: true });
  }, [phase]);

  // The thinking countdown; it never starts a recording.
  useEffect(() => {
    if (phase !== "think") return;
    const id = setInterval(() => {
      const left = Math.max(0, THINK_SECONDS - (performance.now() - thinkStart.current) / 1000);
      setThinkLeft(Math.ceil(left));
    }, 250);
    return () => clearInterval(id);
  }, [phase]);

  const finish = useCallback(() => {
    const r = recRef.current;
    if (!r) return;
    recRef.current = null;
    clearInterval(r.timer);
    const take = r.take;
    const land = (blob: Blob) => {
      stopRecording(r);
      if (!mounted.current) return;
      const t = textRef.current;
      if (onlySilence(take)) {
        // No take is kept; the same question and words, the countdown already over.
        restartThinking(0);
        setNotice("silence");
        setAnnounce(t.silence);
        setPhase("think", true);
        return;
      }
      takeId.current += 1;
      const made: Take = { id: takeId.current, url: URL.createObjectURL(blob), seconds: takeSeconds(take.ticks), pauses: take.pauses, points: take.points };
      const prev = takesRef.current;
      // A third take keeps Take 1 and replaces Take 2, so the learner always compares with the start.
      const next = prev.length > 1 ? [prev[0], made] : [...prev, made];
      setTakes(next);
      setAnnounce(next.length > 1 ? t.twoTakes : t.oneTake);
      setPhase("done", true);
    };
    const blobOf = () => new Blob(r.chunks, { type: r.recorder.mimeType || r.mime || "audio/webm" });
    if (r.recorder.state === "inactive") {
      land(blobOf());
      return;
    }
    r.recorder.onstop = () => land(blobOf());
    try {
      r.recorder.stop();
    } catch {
      land(blobOf());
    }
  }, [restartThinking, setPhase, setTakes]);

  // During a recording: a hidden tab, a closing page or an ended microphone track stops it and
  // keeps what was recorded.
  useEffect(() => {
    if (phase !== "rec") return;
    const onHidden = () => {
      if (document.visibilityState === "hidden") finish();
    };
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", finish);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", finish);
    };
  }, [phase, finish]);

  const resetRound = useCallback(() => {
    if (spinTimer.current) clearInterval(spinTimer.current);
    setTakes([]);
    setQuestion(null);
    setFlick(null);
    setWords([]);
    setNotice(null);
  }, [setTakes]);

  function chooseLevel(next: KtLevel) {
    const p = phaseRef.current;
    if (p === "spin" || p === "rec" || opening) return;
    setChosen(next);
    const prog = progress();
    storeProgress({ ...prog, level: next });
    // The pressed level is saved as the pick and leaves the round alone, in any phase: the takes
    // live only in memory, so a tap on the highlighted button must not drop them.
    if (next === level) return;
    // Changing the level ends the round.
    resetRound();
    setPhase("start");
  }

  function spin() {
    const p = phaseRef.current;
    if (p === "spin" || p === "rec" || opening) return;
    const pool = pools.get(level) ?? [];
    const prog = progress();
    const picked = pickQuestion(pool, prog.perLevel[level] ?? EMPTY_LEVEL_PROGRESS, Math.random);
    if (!picked) return;
    storeProgress({ level: prog.level, perLevel: { ...prog.perLevel, [level]: picked.progress } });
    const drawn = drawWords(wordPool, Math.random);
    setTakes([]);
    setNotice(null);
    const land = () => {
      if (spinTimer.current) clearInterval(spinTimer.current);
      spinTimer.current = null;
      setQuestion(picked.question);
      setWords(drawn);
      setFlick(null);
      restartThinking(THINK_SECONDS);
      setAnnounce(picked.question.text);
      setPhase("think", true);
    };
    if (window.matchMedia(CALM).matches) {
      land();
      return;
    }
    setPhase("spin");
    let n = SPIN_STEPS;
    setFlick(pool[(n * 7) % pool.length].text);
    spinTimer.current = setInterval(() => {
      n -= 1;
      if (n <= 0) land();
      else setFlick(pool[(n * 7) % pool.length].text);
    }, SPIN_MS);
  }

  function again() {
    if (phaseRef.current !== "done") return;
    setNotice(null);
    restartThinking(THINK_SECONDS);
    setPhase("think", true);
  }

  const tick = useCallback(() => {
    const r = recRef.current;
    const e = engine.current;
    if (!r || !e) return;
    const due = Math.min(MAX_TICKS, Math.floor((performance.now() - r.startedAt) / TICK_MS));
    if (r.take.ticks >= due) return;
    r.analyser.getFloatTimeDomainData(r.buf);
    const value = rms(r.buf);
    let going = true;
    while (going && r.take.ticks < due) {
      going = takeTick(r.take, value, e.clock);
      e.clock += STEP_S;
      e.flight = r.take.flight;
      pushHistory(e, e.flight);
    }
    e.lastTickAt = performance.now();
    if (fillRef.current) fillRef.current.style.width = `${(r.take.ticks / MAX_TICKS) * 100}%`;
    setRecSeconds(Math.floor(r.take.ticks / TICKS_PER_SECOND));
    if (!going) finish();
  }, [finish]);

  async function startTalking() {
    if (phaseRef.current !== "think" || opening) return;
    setNotice(null);
    const AudioCtx: typeof AudioContext | undefined =
      typeof window.AudioContext === "function" ? window.AudioContext : (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    const support = recorderSupport({
      hasGetUserMedia: typeof navigator.mediaDevices?.getUserMedia === "function",
      hasMediaRecorder: typeof MediaRecorder !== "undefined",
    });
    if (support === "unsupported" || !AudioCtx) {
      setNotice("unsupported");
      setAnnounce(unsupported);
      return;
    }
    setOpening(true);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      // Refused, or no device: the learner stays in `think` with the same question.
      setOpening(false);
      setNotice("noMic");
      setAnnounce(textRef.current.noMic);
      return;
    }
    if (!mounted.current || phaseRef.current !== "think") {
      stream.getTracks().forEach((t) => t.stop());
      setOpening(false);
      return;
    }
    let ctx: AudioContext | null = null;
    try {
      ctx = new AudioCtx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      ctx.createMediaStreamSource(stream).connect(analyser);
      if (ctx.state === "suspended") await ctx.resume().catch(() => {});
      const requested = pickRecorderMimeType(typeof MediaRecorder.isTypeSupported === "function" ? (t) => MediaRecorder.isTypeSupported(t) : undefined);
      const options: MediaRecorderOptions = { audioBitsPerSecond: VOICE_RECORDER_BITS_PER_SECOND };
      if (requested) options.mimeType = requested;
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, options);
      } catch {
        recorder = new MediaRecorder(stream);
      }
      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.start();
      const e = (engine.current ??= { flight: START_POINT, history: firstHistory(), clock: 0, acc: 0, run: 0, lastTickAt: 0 });
      const startedAt = performance.now();
      e.lastTickAt = startedAt;
      recRef.current = {
        stream,
        ctx,
        analyser,
        buf: new Float32Array(new ArrayBuffer(analyser.fftSize * 4)),
        recorder,
        chunks,
        mime: requested,
        take: startTake(e.flight),
        startedAt,
        timer: setInterval(tick, TICK_MS),
      };
      stream.getAudioTracks().forEach((t) => t.addEventListener("ended", finish));
    } catch {
      stream.getTracks().forEach((t) => t.stop());
      ctx?.close().catch(() => {});
      setOpening(false);
      setNotice("unsupported");
      setAnnounce(unsupported);
      return;
    }
    setRecSeconds(0);
    setOpening(false);
    setPhase("rec", true);
  }

  // The scene: one requestAnimationFrame loop, writing through refs. Outside `rec` the dino idles
  // (not under reduced motion); in `rec` the ticks move it and the frame only draws.
  useEffect(() => {
    const calm = window.matchMedia(CALM);
    const narrow = window.matchMedia(NARROW);
    const e = (engine.current ??= { flight: START_POINT, history: firstHistory(), clock: 0, acc: 0, run: 0, lastTickAt: 0 });
    const scene = sceneRef.current;
    const far = scene?.querySelector<SVGGElement>('[data-hill="far"]') ?? null;
    const near = scene?.querySelector<SVGGElement>('[data-hill="near"]') ?? null;
    let raf = 0;
    let last = 0;
    function frame(now: number) {
      const dt = Math.min(0.1, (now - (last || now)) / 1000);
      last = now;
      const p = phaseRef.current;
      if (p !== "done" && scene) {
        const recording = p === "rec" && recRef.current !== null;
        let frac = 0;
        if (recording) {
          frac = Math.max(0, Math.min(1, (now - e.lastTickAt) / TICK_MS));
        } else if (!calm.matches) {
          e.acc += dt;
          while (e.acc >= STEP_S) {
            e.acc -= STEP_S;
            e.clock += STEP_S;
            e.flight = idleStep(e.flight, e.clock);
            pushHistory(e, e.flight);
          }
          frac = e.acc / STEP_S;
        }
        const W = scene.clientWidth;
        const H = scene.clientHeight;
        const dino = dinoRef.current;
        const ribbon = ribbonRef.current;
        if (W > 0 && H > 0 && dino && ribbon) {
          const n = narrow.matches;
          const box = dinoBox(W, H, n, e.flight.h);
          dino.style.left = "0";
          dino.style.top = "0";
          dino.style.width = `${box.width}px`;
          dino.style.transform = `translate(${box.x.toFixed(1)}px, ${box.y.toFixed(1)}px) rotate(${dinoTilt(recording, e.flight.w)}deg)`;
          ribbon.setAttribute("viewBox", `0 0 ${W} ${H}`);
          const paths = scenePaths(W, H, n, e.flight, e.history, frac);
          const els = ribbon.children;
          for (let i = 0; i < els.length && i < paths.length; i++) els[i].setAttribute("d", paths[i]);
        }
        if (!calm.matches) {
          e.run += dt * hillSpeed(recording, e.flight.w);
          const s = hillShift(e.run);
          far?.setAttribute("transform", `translate(${s.far.toFixed(1)} 0)`);
          near?.setAttribute("transform", `translate(${s.near.toFixed(1)} 0)`);
        }
      }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const busy = phase === "spin" || phase === "rec" || opening;
  const shown = flick ?? question?.text ?? null;
  const noticeText = notice === "noMic" ? text.noMic : notice === "silence" ? text.silence : notice === "unsupported" ? unsupported : null;
  const showWords = (phase === "think" || phase === "rec") && words.length > 0;

  return (
    <div className="flex flex-col gap-3.5" data-kt="player" data-kt-phase={phase}>
      <p className="sr-only" aria-live="polite" data-kt="announce">
        {announce}
      </p>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 font-semibold text-foreground">
        <span id="kt-level-label">{text.level}</span>
        <div role="group" aria-labelledby="kt-level-label" className="flex overflow-hidden rounded-2xl border-2 border-ink max-sm:w-full" data-kt="levels">
          {KT_LEVELS.map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={l === level}
              disabled={busy}
              onClick={() => chooseLevel(l)}
              className="min-h-11 min-w-[68px] border-l-2 border-ink bg-card px-4 font-bold text-foreground outline-none first:border-l-0 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand aria-pressed:bg-highlight aria-pressed:text-highlight-foreground disabled:cursor-default disabled:aria-[pressed=false]:text-muted-foreground max-sm:min-w-0 max-sm:flex-1 max-sm:px-1.5"
            >
              {l}
            </button>
          ))}
        </div>
        <span className="text-base font-medium text-muted-foreground">{text.time}</span>
      </div>

      <section ref={sceneRef} aria-label={text.sceneLabel} className="kt-scene" data-phase={phase}>
        {sky}
        <svg ref={ribbonRef} className="kt-ribbon" aria-hidden="true">
          {RAINBOW_FILL.map((c) => (
            <path key={c} className={c} />
          ))}
        </svg>
        <div ref={dinoRef} className="kt-dino" data-pose={phase === "rec" ? "happy" : "fly"} aria-hidden="true">
          {POSES.map((p) => (
            <PlainImage key={p} src={`/images/dino/doors/${p}.webp`} alt="" width={720} height={480} unoptimized loading="eager" draggable={false} className={`kt-pose-${p}`} />
          ))}
        </div>
        <div className="kt-cloud">
          <svg aria-hidden="true" viewBox="0 0 380 190" preserveAspectRatio="none">
            <path className="fill-night-white stroke-rainbow-6" strokeWidth="3" d={CLOUD_PATH} />
          </svg>
          <p
            lang={shown ? "en" : undefined}
            className="kt-q"
            data-kt="question"
            data-question-id={flick === null ? question?.id : undefined}
            data-long={(shown ?? "").length > KT_LONG_QUESTION ? "" : undefined}
            data-empty={shown ? undefined : ""}
          >
            {shown ?? text.emptyCloud}
          </p>
        </div>
        {showWords && (
          <div className="kt-words" data-kt="words">
            <small>{text.words}</small>
            {words.map((w) => (
              <span key={w} lang="en">
                {w}
              </span>
            ))}
          </div>
        )}
        {phase === "done" && question && (
          <div className="kt-result" data-kt="result">
            <h2 className="font-display">{takes.length > 1 ? text.twoTakes : text.oneTake}</h2>
            <p lang="en">{question.text}</p>
            <TakeResult takes={takes} text={text} lang={lang} />
          </div>
        )}
      </section>

      <div
        className="flex min-h-24 flex-wrap items-center justify-between gap-x-6 gap-y-3.5 rounded-[20px] border-2 border-ink bg-card px-[22px] py-[18px] text-foreground max-sm:p-4"
        data-kt="panel"
      >
        {noticeText && (
          <p className="basis-full text-sm font-semibold text-destructive-text sm:text-base" data-kt="notice">
            {noticeText}
          </p>
        )}
        {phase === "start" && (
          <>
            <span>{text.startLine}</span>
            <button ref={spinRef} type="button" className={MAIN_BUTTON_CLASS} onClick={spin}>
              {text.spin}
            </button>
          </>
        )}
        {phase === "spin" && <span>{text.spinning}</span>}
        {phase === "think" && (
          <>
            <span data-kt="countdown">{thinkLeft > 0 ? fillN(text.think, thinkLeft) : text.ready}</span>
            <div className={ROW_CLASS}>
              <button type="button" className={BUTTON_CLASS} onClick={spin} disabled={opening}>
                {text.another}
              </button>
              <button ref={startRef} type="button" className={BUTTON_CLASS} onClick={startTalking} disabled={opening} aria-busy={opening || undefined}>
                <span aria-hidden="true" className="size-4 flex-none rounded-full bg-[var(--door-wrong)]" />
                {text.startTalking}
              </button>
            </div>
          </>
        )}
        {phase === "rec" && (
          <>
            <span className="font-display text-[26px] font-extrabold leading-none tabular-nums" data-kt="clock">
              {clock(recSeconds)}
            </span>
            <div className="h-3 min-w-0 flex-[1_1_220px] overflow-hidden rounded-md bg-muted" aria-hidden="true">
              <i ref={fillRef} className="block h-full w-0 rounded-md bg-brand" />
            </div>
            <button ref={finishRef} type="button" className={`${BUTTON_CLASS} max-sm:w-full`} onClick={finish}>
              <span aria-hidden="true" className="size-4 flex-none rounded-[3px] bg-[var(--door-wrong)]" />
              {text.finish}
            </button>
          </>
        )}
        {phase === "done" && (
          <div className={ROW_CLASS}>
            <button ref={againRef} type="button" className={MAIN_BUTTON_CLASS} onClick={again}>
              {text.again}
            </button>
            <button type="button" className={BUTTON_CLASS} onClick={spin}>
              {text.newQuestion}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
