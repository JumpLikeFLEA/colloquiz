"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { DINO_X, GROUND, OBSTACLE_H, PICKUP_H, jump, readyState, startRun, step, type GameState } from "@/lib/dinoGame/engine";
import { OFFSET_CTA_CLASS, OUTLINE_CTA_CLASS } from "../surfaceClasses";
import { dinoCopy } from "./dinoCopy";

/**
 * The secret game's field (docs/decisions/0278). The rules are the pure engine
 * (lib/dinoGame/engine.ts); this file owns the clock, the input and the drawing. The field is
 * DOM, as in the owner's prototype (`docs/design/alina-cher/Game.dc.html`), not a canvas:
 * a handful of positioned spans a frame, in the surface's fonts and tokens, with the text
 * readable in a DOM snapshot.
 *
 * Input: the field is one `<button>`. A pointer press, Space, the up arrow or Enter jumps
 * (or starts the first run); those keys are handled on the button with preventDefault, so
 * nothing scrolls and there is no window-wide key listener. A click with `detail === 0` (a
 * screen reader's activation, which sends no pointer event) counts as a press too. After a
 * run ends the field ignores presses until "Play again", and focus moves to the end card's
 * title, so a held Space cannot restart a run the player hasn't seen end.
 *
 * Clock: one requestAnimationFrame loop while a run is on. A frame longer than 33 ms is
 * stepped as 33 ms (the engine's cap), and the clock restarts when the tab comes back, so a
 * hidden tab pauses the run where it was (requestAnimationFrame does not run while hidden).
 *
 * Best score: a per-device number in localStorage (`alina.dino.best.v1`), read through
 * useSyncExternalStore and written in try/catch; never sent anywhere (0277's deviation table).
 * Under prefers-reduced-motion the run plays (the player starts it) without the trot and the
 * floating "+1" (app/globals.css).
 */

const BEST_KEY = "alina.dino.best.v1";
const bestListeners = new Set<() => void>();

function readBest(): number {
  try {
    const n = Number(window.localStorage.getItem(BEST_KEY));
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

function subscribeBest(onChange: () => void): () => void {
  bestListeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    bestListeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

function writeBest(n: number): void {
  try {
    window.localStorage.setItem(BEST_KEY, String(n));
  } catch {
    // Private mode or blocked storage: the best still shows for this visit (sessionBest).
  }
  for (const l of bestListeners) l();
}

const JUMP_KEYS = new Set([" ", "Spacebar", "ArrowUp", "Enter"]);

function newSeed(): number {
  return (Date.now() ^ Math.floor(Math.random() * 4_294_967_296)) >>> 0;
}

export function DinoGame({ lang, labels, dino }: { lang: SurfaceLang; labels: string[]; dino: ReactNode }) {
  const t = dinoCopy[lang];
  const [game, setGame] = useState<GameState>(() => readyState(0));
  const [sessionBest, setSessionBest] = useState(0);
  const [newBest, setNewBest] = useState(false);
  const storedBest = useSyncExternalStore(subscribeBest, readBest, () => 0);
  const best = Math.max(storedBest, sessionBest);

  const gameRef = useRef(game);
  const sessionBestRef = useRef(0);
  const fieldRef = useRef<HTMLButtonElement>(null);
  const overTitleRef = useRef<HTMLHeadingElement>(null);
  const running = game.mode === "run";

  const commit = (next: GameState) => {
    gameRef.current = next;
    setGame(next);
  };

  const start = () => {
    setNewBest(false);
    commit(startRun(newSeed()));
    fieldRef.current?.focus();
  };

  const press = () => {
    const g = gameRef.current;
    if (g.mode === "ready") start();
    else if (g.mode === "run") commit(jump(g));
  };

  useEffect(() => {
    if (!running) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const width = fieldRef.current?.clientWidth ?? 1000;
      const next = step(gameRef.current, (now - last) / 1000, width, labels);
      last = now;
      gameRef.current = next;
      setGame(next);
      if (next.mode === "over") {
        if (next.score > Math.max(readBest(), sessionBestRef.current)) {
          sessionBestRef.current = next.score;
          setNewBest(true);
          setSessionBest(next.score);
          writeBest(next.score);
        }
        return;
      }
      frame = window.requestAnimationFrame(tick);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") last = performance.now();
    };
    frame = window.requestAnimationFrame(tick);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [running, labels]);

  useEffect(() => {
    if (game.mode === "over") overTitleRef.current?.focus();
  }, [game.mode]);

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!JUMP_KEYS.has(e.key)) return;
    e.preventDefault();
    if (!e.repeat) press();
  };
  const onKeyUp = (e: KeyboardEvent<HTMLButtonElement>) => {
    // Space activates a button on key up; the press already happened on key down.
    if (JUMP_KEYS.has(e.key)) e.preventDefault();
  };
  const onClick = (e: MouseEvent<HTMLButtonElement>) => {
    if (e.detail === 0) press();
  };

  return (
    <div className="flex flex-col gap-4">
      <dl className="flex gap-2.5 self-start sm:self-end">
        <Tile value={game.score} label={t.phrases} accent />
        <Tile value={game.passed} label={t.passed} />
        <Tile value={best} label={t.best} highlight />
      </dl>

      <div className="relative h-[360px] overflow-hidden rounded-2xl border-2 border-ink bg-card shadow-offset sm:h-[400px]">
        <button
          ref={fieldRef}
          type="button"
          aria-label={t.field}
          onPointerDown={press}
          onKeyDown={onKeyDown}
          onKeyUp={onKeyUp}
          onClick={onClick}
          className="grid-paper absolute inset-0 block size-full cursor-pointer touch-manipulation select-none rounded-[14px] outline-none [-webkit-touch-callout:none] focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-brand"
        >
          <span aria-hidden="true" className="absolute inset-x-0 h-0 border-t-[3px] border-dashed border-ink" style={{ bottom: GROUND }} />
          <span
            aria-hidden="true"
            className="absolute inset-x-0 bottom-[22px] h-[3px]"
            style={{
              backgroundImage: "linear-gradient(90deg, var(--border) 50%, transparent 50%)",
              backgroundSize: "40px 3px",
              backgroundPosition: `${-game.ground}px 0`,
            }}
          />

          {game.obstacles.map((o) => (
            <span
              key={o.id}
              aria-hidden="true"
              className={`absolute left-0 flex items-center justify-center whitespace-nowrap rounded-[21px_21px_21px_6px] border-2 ${
                o.quiet
                  ? "border-dashed border-muted-foreground/60 bg-card/70 pb-2 text-xl font-extrabold tracking-widest text-muted-foreground"
                  : "border-muted-foreground bg-muted font-accent text-xl font-bold text-muted-foreground"
              }`}
              style={{ bottom: GROUND + 2, width: o.w, height: OBSTACLE_H, transform: `translateX(${o.x}px)` }}
            >
              {o.label}
            </span>
          ))}

          {game.pickups.map((p) => (
            <span
              key={p.id}
              aria-hidden="true"
              lang="en"
              className="absolute left-0 flex items-center justify-center whitespace-nowrap rounded-full border-2 border-ink bg-brand font-display text-[13px] font-extrabold text-white shadow-[3px_3px_0_0_var(--ink)]"
              style={{ bottom: p.y, width: p.w, height: PICKUP_H, transform: `translateX(${p.x}px)` }}
            >
              {p.label}
            </span>
          ))}

          {game.pops.map((p) => (
            <span
              key={p.id}
              aria-hidden="true"
              lang="en"
              className="dino-pop-up absolute whitespace-nowrap font-display text-lg font-extrabold text-brand-text"
              style={{ left: p.x, bottom: p.y }}
            >
              +1 · {p.label}
            </span>
          ))}

          <span aria-hidden="true" className="absolute block h-[66px] w-[110px]" style={{ left: DINO_X, bottom: GROUND + game.y }}>
            <span className={`block ${running && game.y === 0 ? "dino-run" : ""}`}>{dino}</span>
          </span>
        </button>

        {game.mode === "ready" && (
          <Overlay>
            <p className="font-display text-xl font-extrabold leading-tight text-foreground sm:text-2xl">{t.readyTitle}</p>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">{t.readyText}</p>
            <button type="button" onClick={start} className={OFFSET_CTA_CLASS}>
              {t.start}
            </button>
          </Overlay>
        )}

        {game.mode === "over" && (
          <Overlay veil>
            <p className="font-accent text-xl font-bold text-brand-text">{newBest ? t.newBest : t.oops}</p>
            <h2 ref={overTitleRef} tabIndex={-1} className="font-display text-xl font-extrabold leading-tight text-foreground outline-none sm:text-3xl">
              {t.overTitle(game.score)}
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{t.overText}</p>
            <div className="flex flex-wrap justify-center gap-3">
              <button type="button" onClick={start} className={OUTLINE_CTA_CLASS}>
                {t.again}
              </button>
              <Link href="/start" className={OFFSET_CTA_CLASS}>
                {t.findCourse}
              </Link>
            </div>
          </Overlay>
        )}
      </div>
    </div>
  );
}

function Tile({ value, label, accent, highlight }: { value: number; label: string; accent?: boolean; highlight?: boolean }) {
  return (
    <div
      className={`flex min-w-16 flex-col-reverse items-center rounded-xl border-2 border-ink px-3.5 py-1.5 ${
        highlight ? "bg-highlight text-highlight-foreground" : "bg-card text-foreground"
      }`}
    >
      <dt className="text-xs">{label}</dt>
      <dd className={`font-display text-2xl font-extrabold tabular-nums ${accent ? "text-brand-text" : ""}`}>{value}</dd>
    </div>
  );
}

function Overlay({ children, veil }: { children: ReactNode; veil?: boolean }) {
  return (
    // m-auto, not items-center: a card taller than the field then scrolls from its top instead of losing it.
    <div className={`pointer-events-none absolute inset-0 flex overflow-y-auto p-3 ${veil ? "bg-paper/60" : ""}`}>
      <div className="pointer-events-auto m-auto flex max-w-[26rem] flex-col items-center gap-2.5 rounded-2xl border-2 border-ink bg-card px-5 py-4 text-center shadow-[6px_6px_0_0_var(--brand)] sm:gap-3 sm:px-7 sm:py-6">
        {children}
      </div>
    </div>
  );
}
