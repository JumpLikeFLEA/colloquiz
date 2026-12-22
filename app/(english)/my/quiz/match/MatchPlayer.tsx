"use client";

import { Check, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { clearLegacyMatchBest } from "@/lib/quiz/clearMatchBest";
import { firstTryCount, initialMatch, lookAgain, parseTile, pick, type MatchBoard, type MatchState, type TileKey } from "@/lib/quiz/match";
import { OFFSET_CTA_CLASS, OUTLINE_CTA_CLASS } from "../../../surfaceClasses";
import type { MatchStrings } from "./matchCopy";

const fill = (t: string, v: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));

/** The canvas's timeline (0345): the pair slides together, snaps, then drops into the tray. */
const JOIN_MS = 370;
const GONE_MS = 1500;
const SETTLE_MS = 1800;
const WRONG_MS = 900;

/** Spark offsets from the seam, in px (the canvas's burst). Numbers only; the colours are tokens. */
const SPARKS: [number, number][] = [
  [-118, -78], [-62, -92], [62, -92], [118, -78], [-150, -66], [150, -66], [-118, 80], [-62, 94], [0, 100], [62, 94], [118, 80], [-150, 68], [150, 68],
];
const SPARK_COLOUR = ["bg-highlight", "bg-brand", "bg-success", "bg-brand-border"];

const TILE_CLASS =
  "relative flex min-h-24 w-full items-center justify-center rounded-2xl border-2 px-2.5 py-2 text-center text-sm font-semibold leading-snug text-foreground break-words outline-none sm:min-h-28 sm:px-3 sm:text-base lg:text-lg focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-paper [transition:translate_360ms_cubic-bezier(0.5,0,0.3,1),scale_300ms,opacity_300ms,background-color_160ms,border-color_160ms,box-shadow_160ms,border-radius_160ms] motion-reduce:transition-none";
// The two sides at rest: English violet, Russian yellow (0345), each with a 3px lip of its colour.
const TILE_EN_CLASS = "border-brand bg-card shadow-[0_3px_0_0_var(--brand)] hover:-translate-y-0.5 motion-reduce:hover:translate-y-0";
const TILE_RU_CLASS = "border-highlight bg-card shadow-[0_3px_0_0_var(--highlight)] hover:-translate-y-0.5 motion-reduce:hover:translate-y-0";
// Selected: lifted, a deeper lip, a tint of its side's colour; `aria-pressed` says it too.
const TILE_EN_SELECTED_CLASS = "border-brand bg-brand-subtle shadow-[0_7px_0_0_var(--brand)] -translate-y-1 motion-reduce:translate-y-0";
const TILE_RU_SELECTED_CLASS = "border-highlight bg-highlight/25 shadow-[0_7px_0_0_var(--highlight)] -translate-y-1 motion-reduce:translate-y-0";
// The pair sliding together: its side's tint, not yet green.
const TILE_EN_JOIN_CLASS = "border-brand bg-brand-subtle shadow-[0_3px_0_0_var(--brand)]";
const TILE_RU_JOIN_CLASS = "border-highlight bg-highlight/25 shadow-[0_3px_0_0_var(--highlight)]";
// `--destructive-text`, not `--destructive`: equal in light, and in dark the readable red (`--destructive` is a deep fill for a white label there).
const TILE_WRONG_CLASS = "match-shake border-destructive-text bg-destructive-subtle shadow-[0_3px_0_0_var(--destructive-text)]";
const TILE_RIGHT_CLASS = "border-success bg-success-subtle shadow-[0_3px_0_0_var(--success)]";
const BADGE_CLASS = "match-pop pointer-events-none absolute -top-3 right-2 z-10 flex size-8 items-center justify-center rounded-full border-2 bg-card";

type Phase = "join" | "snap" | "gone";
type Point = { x: number; y: number };
/** `en`/`ru`: each tile's shift to the meeting point; `seam`: where they touch, for the burst. All null under reduced motion. */
type Anim = { phase: Phase; en: Point | null; ru: Point | null; seam: Point | null };

/**
 * VIS-010 (docs/decisions/0347, the canvas of 0345) — Match's player. The round comes from the
 * server (lib/quiz/match.ts); this holds only the game in progress, in memory. One grid of native
 * buttons in DOM order, so Tab follows the grid and Enter or Space picks. A right pair slides
 * together (a measured `translate` to the midpoint of the two tiles), snaps, bursts and drops into
 * the tray; every tile ignores taps while it moves. A wrong pair turns red, shakes and shows ✕ for
 * 0.9 s. Verdicts are in a polite status region, in words. A found pair's tiles end `invisible`,
 * which keeps the grid from jumping and takes them out of the tab order. Under reduced motion
 * nothing moves: the colours, the ✓, the ✕ and the tray carry every change. Nothing is stored:
 * no clock, no best, no box (0345 decision 2); the old best-time key is cleared once on load.
 */
export function MatchPlayer({ board, text, hubHref, againHref, studyHref }: { board: MatchBoard; text: MatchStrings; hubHref: string; againHref: string; studyHref: string }) {
  const [game, setGame] = useState<MatchState>(initialMatch);
  const [anims, setAnims] = useState<Record<string, Anim>>({});
  const [tray, setTray] = useState<string[]>([]);
  const [wrong, setWrong] = useState<TileKey[]>([]);
  const [say, setSay] = useState("");
  const boardRef = useRef<HTMLDivElement>(null);
  const tileRefs = useRef<Partial<Record<TileKey, HTMLButtonElement | null>>>({});
  const doneRef = useRef<HTMLHeadingElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const wrongTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Pairs found so far, for the focus move (read in a timer, after renders this closure never saw). */
  const foundRef = useRef(new Set<string>());
  const pairOf = new Map(board.pairs.map((p) => [p.id, p]));
  const total = board.pairs.length;
  const done = tray.length >= total;
  const busy = Object.values(anims).some((a) => a.phase !== "gone");

  useEffect(() => {
    clearLegacyMatchBest();
    const pending = timers.current;
    return () => {
      pending.forEach(clearTimeout);
      if (wrongTimer.current) clearTimeout(wrongTimer.current);
    };
  }, []);
  useEffect(() => {
    if (done) doneRef.current?.focus();
  }, [done]);

  const later = (ms: number, fn: () => void) => {
    timers.current.push(setTimeout(fn, ms));
  };

  /** Where the two tiles meet: English on the left, Russian on the right, at their midpoint, inside the board. */
  function joinAt(pair: string): Omit<Anim, "phase"> {
    const calm = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const area = boardRef.current?.getBoundingClientRect();
    const a = tileRefs.current[`en:${pair}`]?.getBoundingClientRect();
    const b = tileRefs.current[`ru:${pair}`]?.getBoundingClientRect();
    if (calm || !area || !a || !b) return { en: null, ru: null, seam: null };
    const w = a.width;
    const ax = a.left - area.left;
    const bx = b.left - area.left;
    const ay = a.top - area.top;
    const by = b.top - area.top;
    const mid = (ax + bx + w) / 2;
    // The two borders overlap by 2px, so the joined pair reads as one block.
    const left = Math.min(Math.max(mid - w + 1, 0), Math.max(0, area.width - 2 * w + 2));
    const top = (ay + by) / 2;
    return { en: { x: left - ax, y: top - ay }, ru: { x: left + w - 2 - bx, y: top - by }, seam: { x: left + w - 1, y: top + a.height / 2 } };
  }

  /** After a found pair leaves the grid, keyboard focus goes to the next tile still in play. */
  function refocus(pair: string, after: number) {
    const active = document.activeElement;
    const lost = active === document.body || active === tileRefs.current[`en:${pair}`] || active === tileRefs.current[`ru:${pair}`];
    if (!lost) return;
    const order = [...board.tiles.slice(after + 1), ...board.tiles.slice(0, after + 1)];
    const next = order.find((t) => !foundRef.current.has(parseTile(t).pair));
    if (next) tileRefs.current[next]?.focus();
  }

  function press(tile: TileKey) {
    if (busy || done || wrong.includes(tile)) return;
    const { state: next, result } = pick(game, tile);
    if (result === "ignored") return;
    setGame(next);
    if (result === "selected" || result === "cleared") return;
    const prior = game.selected;
    if (result === "wrong") {
      setWrong(prior ? [prior, tile] : [tile]);
      setSay(text.wrong);
      if (wrongTimer.current) clearTimeout(wrongTimer.current);
      wrongTimer.current = setTimeout(() => setWrong([]), WRONG_MS);
      return;
    }
    const { pair } = parseTile(tile);
    foundRef.current.add(pair);
    const p = pairOf.get(pair);
    const at = board.tiles.indexOf(tile);
    setAnims((m) => ({ ...m, [pair]: { phase: "join", ...joinAt(pair) } }));
    later(JOIN_MS, () => {
      setAnims((m) => (m[pair] ? { ...m, [pair]: { ...m[pair], phase: "snap" } } : m));
      setSay(fill(text.matched, { en: p?.phrase ?? "", ru: p?.translation ?? "" }));
    });
    later(GONE_MS, () => {
      setAnims((m) => (m[pair] ? { ...m, [pair]: { ...m[pair], phase: "gone" } } : m));
      setTray((t) => [...t, pair]);
    });
    later(SETTLE_MS, () => {
      setAnims((m) => {
        const rest = { ...m };
        delete rest[pair];
        return rest;
      });
      refocus(pair, at);
    });
  }

  const missedWords = lookAgain(board, game);

  return (
    <div className="flex flex-col gap-4" data-match={done ? "done" : "player"}>
      <div className="flex items-baseline justify-between gap-4 text-sm font-semibold text-muted-foreground sm:text-base">
        <p role="status" aria-live="polite" className="min-w-0 break-words" data-match="status">
          {done ? "" : say || text.hint}
        </p>
        <p className="flex-none tabular-nums" data-match="count">
          {fill(text.count, { n: tray.length, total })}
        </p>
      </div>

      {done ? (
        <div className="match-pop flex flex-col items-center gap-3 rounded-2xl border-2 border-ink bg-highlight px-5 py-8 text-center text-highlight-foreground shadow-offset sm:px-8 sm:py-10" data-match="end">
          <h2 ref={doneRef} tabIndex={-1} className="font-display text-3xl font-extrabold leading-tight tracking-tight outline-none sm:text-4xl">
            {text.doneTitle}
          </h2>
          <p className="text-base sm:text-lg" data-match="first-try">
            {fill(text.firstTry, { k: firstTryCount(game, total), total })}
          </p>
          {missedWords.length > 0 && (
            <p lang="en" className="max-w-xl break-words text-base sm:text-lg" data-match="look-again">
              {fill(text.lookAgain, { words: missedWords.join(", ") })}
            </p>
          )}
          <div className="mt-3 flex flex-wrap justify-center gap-3">
            <Link href={againHref} prefetch={false} className={OFFSET_CTA_CLASS}>
              {text.again}
            </Link>
            <Link href={studyHref} prefetch={false} className={OUTLINE_CTA_CLASS}>
              {text.study}
            </Link>
            <Link href={hubHref} prefetch={false} className={OUTLINE_CTA_CLASS}>
              {text.back}
            </Link>
          </div>
        </div>
      ) : (
        <div ref={boardRef} role="group" aria-label={text.boardLabel} className="relative grid auto-rows-fr grid-cols-2 gap-3 sm:gap-4 min-[760px]:grid-cols-4" data-match="board">
          {board.tiles.map((tile) => {
            const { side, pair } = parseTile(tile);
            const en = side === "en";
            const word = pairOf.get(pair);
            const anim = anims[pair];
            const found = game.matched.includes(pair);
            const gone = found && !anim;
            const isWrong = wrong.includes(tile);
            const selected = game.selected === tile;
            const inert = found || busy || isWrong;
            const look = anim
              ? `${anim.phase === "join" ? (en ? TILE_EN_JOIN_CLASS : TILE_RU_JOIN_CLASS) : TILE_RIGHT_CLASS} ${anim.phase === "snap" ? "match-snap" : ""} ${anim.seam ? (en ? "rounded-r-none" : "rounded-l-none") : ""} ${en ? "z-20" : "z-30"} ${anim.phase === "gone" ? "opacity-0" : ""}`
              : gone
                ? `${TILE_RIGHT_CLASS} invisible opacity-0`
                : isWrong
                  ? `${TILE_WRONG_CLASS} z-10`
                  : selected
                    ? en
                      ? TILE_EN_SELECTED_CLASS
                      : TILE_RU_SELECTED_CLASS
                    : `${en ? TILE_EN_CLASS : TILE_RU_CLASS} ${busy ? "opacity-45" : ""}`;
            // Joined tiles are moved with the `translate` property, which `match-snap`'s `scale` composes with; leaving, they drop 40px and shrink.
            const shift = anim ? (en ? anim.en : anim.ru) : null;
            const style: CSSProperties | undefined =
              anim && shift ? (anim.phase === "gone" ? { translate: `${shift.x}px ${shift.y + 40}px`, scale: "0.7" } : { translate: `${shift.x}px ${shift.y}px` }) : undefined;
            return (
              <button
                key={tile}
                ref={(el) => {
                  tileRefs.current[tile] = el;
                }}
                type="button"
                lang={side}
                aria-pressed={selected}
                aria-disabled={inert || undefined}
                data-tile={tile}
                data-side={side}
                data-state={anim ? anim.phase : gone ? "found" : isWrong ? "wrong" : selected ? "selected" : "idle"}
                onClick={() => press(tile)}
                className={`${TILE_CLASS} ${look}`}
                style={style}
              >
                {en ? word?.phrase : word?.translation}
                {isWrong && (
                  <span aria-hidden="true" className={`${BADGE_CLASS} border-destructive-text text-destructive-text`}>
                    <X className="size-4" strokeWidth={3} />
                  </span>
                )}
                {anim && !anim.seam && anim.phase !== "gone" && (
                  <span aria-hidden="true" className={`${BADGE_CLASS} border-success text-success`}>
                    <Check className="size-4" strokeWidth={3} />
                  </span>
                )}
              </button>
            );
          })}
          {Object.entries(anims).map(([pair, a]) =>
            a.phase === "snap" && a.seam ? (
              <div key={pair} aria-hidden="true" className="pointer-events-none absolute z-40 size-0" style={{ left: a.seam.x, top: a.seam.y }}>
                {SPARKS.map(([x, y], i) => (
                  <span
                    key={i}
                    className={`match-spark absolute -left-1.5 -top-1.5 w-3 motion-reduce:hidden ${SPARK_COLOUR[i % 4]} ${i % 3 === 1 ? "h-1.5" : "h-3"} ${i % 3 === 0 ? "rounded-full" : "rounded-sm"}`}
                    style={{ transform: `translate(${x}px, ${y}px) rotate(${(i * 37) % 90}deg)` }}
                  />
                ))}
                <span className="match-pop absolute -left-5 -top-[4.75rem] flex size-11 items-center justify-center rounded-full border-2 border-success bg-card text-success">
                  <Check className="size-6" strokeWidth={3} />
                </span>
              </div>
            ) : null,
          )}
        </div>
      )}

      <ul aria-label={text.trayLabel} className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-match="tray">
        {board.pairs.map((_, i) => {
          const pair = tray[i];
          const p = pair ? pairOf.get(pair) : undefined;
          return p ? (
            <li key={i} className="match-pop flex min-h-11 overflow-hidden rounded-xl border-2 border-success bg-success-subtle text-sm font-semibold text-foreground">
              <span lang="en" className="flex flex-1 basis-0 items-center justify-center break-words border-r-2 border-success px-2 py-1.5 text-center">
                {p.phrase}
              </span>
              <span lang="ru" className="flex flex-1 basis-0 items-center justify-center break-words px-2 py-1.5 text-center">
                {p.translation}
              </span>
            </li>
          ) : (
            <li key={i} aria-hidden="true" className="min-h-11 rounded-xl border-2 border-dashed border-ink/20" />
          );
        })}
      </ul>
    </div>
  );
}
