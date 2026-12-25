"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import type { KeepTalkingStrings } from "@/lib/keepTalking/copy";
import { countText, fillN } from "@/lib/keepTalking/facts";
import { RESULT_HEIGHT, RESULT_WIDTH, resultPaths, type FlightPoint } from "@/lib/keepTalking/flight";

/** One take, kept in the browser's memory only: its audio as a blob URL and its saved flight. */
export type Take = { id: number; url: string; seconds: number; pauses: number; points: FlightPoint[] };

const RAINBOW_FILL = ["fill-rainbow-1", "fill-rainbow-2", "fill-rainbow-3", "fill-rainbow-4", "fill-rainbow-5", "fill-rainbow-6"];
const NARROW = "(max-width: 640px)";

function subscribeNarrow(onChange: () => void): () => void {
  const mq = window.matchMedia(NARROW);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/**
 * The result screen's takes (docs/decisions/0366; the mock-up's `takeHtml`): per take a round white
 * Play button, its rainbow drawn from the saved `{h, w}` (at most 240 points), and "Take N", its
 * length and its long pauses. Only one take plays at a time; Play toggles to Pause; while a take
 * plays a white line moves along its rainbow at `currentTime / duration`. MediaRecorder's WebM has
 * no duration until it is read through (Chrome reports Infinity), so the take's own length stands
 * in until the browser knows one.
 */
export function TakeResult({ takes, text, lang }: { takes: readonly Take[]; text: KeepTalkingStrings; lang: SurfaceLang }) {
  const narrow = useSyncExternalStore(subscribeNarrow, () => window.matchMedia(NARROW).matches, () => false);
  const width = narrow ? RESULT_WIDTH.narrow : RESULT_WIDTH.wide;
  const [playing, setPlaying] = useState<number | null>(null);
  /** The takes whose last play the browser refused. */
  const [failed, setFailed] = useState<readonly number[]>([]);
  const audios = useRef<(HTMLAudioElement | null)[]>([]);
  const heads = useRef<(SVGLineElement | null)[]>([]);

  // The white line, through a ref, every frame while a take plays.
  useEffect(() => {
    if (playing === null) return;
    let raf = 0;
    const frame = () => {
      const a = audios.current[playing];
      const line = heads.current[playing];
      const take = takes[playing];
      if (a && line && take) {
        const duration = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : Math.max(1, take.seconds);
        const x = (Math.min(1, a.currentTime / duration) * width).toFixed(1);
        line.setAttribute("x1", x);
        line.setAttribute("x2", x);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [playing, takes, width]);

  // Leaving the result screen stops whatever plays.
  useEffect(() => {
    const els = audios.current;
    return () => els.forEach((a) => a?.pause());
  }, []);

  function toggle(i: number) {
    const a = audios.current[i];
    if (!a) return;
    audios.current.forEach((other, j) => {
      if (j !== i) other?.pause();
    });
    if (a.paused) {
      if (a.ended) a.currentTime = 0;
      // A refused play (an unsupported format, a decode error) says so under the take (PROG-031)
      // instead of quietly showing Play again.
      a.play().catch(() => {
        setPlaying((p) => (p === i ? null : p));
        setFailed((f) => (f.includes(i) ? f : [...f, i]));
      });
      setPlaying(i);
    } else {
      a.pause();
    }
  }

  return (
    <>
      {takes.map((t, i) => {
        const on = playing === i;
        const n = i + 1;
        return (
          <div key={t.id} className="kt-take" data-kt="take" data-seconds={t.seconds} data-pauses={t.pauses}>
            <button type="button" className="kt-play" aria-label={fillN(on ? text.pause : text.play, n)} onClick={() => toggle(i)} data-kt="play">
              <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                {on ? <path fill="currentColor" d="M3.5 2h4v14h-4zM10.5 2h4v14h-4z" /> : <path fill="currentColor" d="M4 1.5v15l12-7.5z" />}
              </svg>
            </button>
            <svg viewBox={`0 0 ${width} ${RESULT_HEIGHT}`} aria-hidden="true" data-kt="rainbow">
              {resultPaths(t.points, width).map((d, k) => (
                <path key={k} className={RAINBOW_FILL[k]} d={d} />
              ))}
              <line
                ref={(el) => {
                  heads.current[i] = el;
                }}
                data-kt="head"
                x1="0"
                x2="0"
                y1="0"
                y2={RESULT_HEIGHT}
                className="stroke-night-white"
                strokeWidth="4"
                strokeLinecap="round"
                opacity={on ? 1 : 0}
              />
            </svg>
            <p>
              <b>{fillN(text.take, n)}</b>
              <span>{countText(text.seconds, lang, t.seconds)}</span>
              <span>{countText(text.pauses, lang, t.pauses)}</span>
            </p>
            {failed.includes(i) && (
              <p className="kt-play-failed" role="status" data-kt="play-failed">
                {text.playFailed}
              </p>
            )}
            <audio
              ref={(el) => {
                audios.current[i] = el;
              }}
              src={t.url}
              preload="auto"
              data-kt="audio"
              onPlay={() => {
                setPlaying(i);
                setFailed((f) => (f.includes(i) ? f.filter((j) => j !== i) : f));
              }}
              onPause={() => setPlaying((p) => (p === i ? null : p))}
              onEnded={() => setPlaying((p) => (p === i ? null : p))}
            />
          </div>
        );
      })}
    </>
  );
}
