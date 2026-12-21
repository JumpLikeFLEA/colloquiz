"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { finalTimeMs, formatMatchTime, initialMatch, isDone, tap, WRONG_PENALTY_MS, type MatchBoard, type MatchState } from "@/lib/quiz/match";
import { readBest, recordBest } from "@/lib/quiz/matchBest";
import { OFFSET_CTA_CLASS, OUTLINE_CTA_CLASS, PAPER_PANEL_CLASS } from "../../../surfaceClasses";
import type { MatchStrings } from "./matchCopy";

/** The best time is read once per render from storage, which never notifies: nothing to subscribe to. */
const subscribeNever = () => () => {};

const fill = (t: string, v: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));

const TILE_CLASS =
  "flex min-h-14 w-full items-center rounded-xl border-2 border-ink bg-card px-2.5 py-2 text-left text-sm font-semibold sm:px-3 sm:text-base leading-snug text-foreground outline-none transition-colors hover:bg-brand-subtle focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-default";
const TILE_SELECTED_CLASS = "border-brand bg-brand-subtle";
const TILE_MISS_CLASS = "border-destructive bg-destructive-subtle";
const TILE_MATCHED_CLASS = "border-brand bg-brand-subtle opacity-60 hover:bg-brand-subtle";

type Done = { ms: number; wrong: number; newBest: boolean; best: number | null };

/**
 * VOC-010 (docs/decisions/0344) — Match's player. The round comes from the server (lib/quiz/match.ts);
 * this holds only the game in progress, in memory, plus the best time in this browser's storage
 * (matchBest.ts). Two native-button columns: a tap on the left selects, a tap on the right matches or
 * costs a second. Keyboard order is the left column, then the right; a matched tile is disabled, so
 * it leaves the tab order, and focus moves to the first word still in play. The clock starts on the
 * first tap (the click event's own timestamp, on the same clock as `performance.now()`) and the verdicts are announced in a polite status region (colour never carries them
 * alone). No box moves and nothing is sent to the server.
 */
export function MatchPlayer({ board, courseId, text, hubHref, againHref, studyHref }: { board: MatchBoard; courseId: string | null; text: MatchStrings; hubHref: string; againHref: string; studyHref: string }) {
  const [state, setState] = useState<MatchState>(initialMatch);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [done, setDone] = useState<Done | null>(null);
  const [miss, setMiss] = useState<{ left: string; right: string } | null>(null);
  const [say, setSay] = useState("");
  const [refocus, setRefocus] = useState(0);
  const leftRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const doneRef = useRef<HTMLHeadingElement>(null);
  const missTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pairOf = new Map(board.pairs.map((p) => [p.id, p]));

  // The stored best: the server render has no storage, so it is "none" there and read on the client; a blocked store is "none" too.
  const best = useSyncExternalStore(subscribeNever, () => readBest(courseId), () => null);
  useEffect(() => {
    if (startedAt === null || done) return;
    const id = setInterval(() => setNow(performance.now()), 100);
    return () => clearInterval(id);
  }, [startedAt, done]);
  useEffect(() => () => {
    if (missTimer.current) clearTimeout(missTimer.current);
  }, []);
  // After a match or a miss the tapped tile is gone or the selection cleared: keyboard focus goes to the first word still in play.
  useEffect(() => {
    if (refocus === 0) return;
    const first = board.left.find((id) => !state.matched.includes(id));
    if (first) leftRefs.current[first]?.focus();
  }, [refocus]); // eslint-disable-line react-hooks/exhaustive-deps -- reads the state the bump came with
  useEffect(() => {
    if (done) doneRef.current?.focus();
  }, [done]);

  function press(side: "left" | "right", id: string, t: number) {
    if (done) return;
    const { state: next, result } = tap(state, side, id);
    if (result === "ignored") return;
    const began = startedAt ?? t;
    if (startedAt === null) {
      setStartedAt(t);
      setNow(t);
    }
    setState(next);
    if (result === "selected") {
      setSay(fill(text.selected, { word: pairOf.get(id)?.phrase ?? "" }));
      return;
    }
    if (result === "wrong") {
      if (state.selected) setMiss({ left: state.selected, right: id });
      if (missTimer.current) clearTimeout(missTimer.current);
      missTimer.current = setTimeout(() => setMiss(null), 700);
      setSay(text.wrong);
      setRefocus((n) => n + 1);
      return;
    }
    setSay(text.matched);
    if (isDone(next, board.pairs.length)) {
      const ms = finalTimeMs(t - began, next.wrong);
      const prior = readBest(courseId);
      const newBest = recordBest(courseId, ms);
      setDone({ ms, wrong: next.wrong, newBest, best: newBest ? ms : prior });
    } else {
      setRefocus((n) => n + 1);
    }
  }

  if (done) {
    return (
      <div className="flex flex-col gap-4" data-match="done">
        <div className={`${PAPER_PANEL_CLASS} flex flex-col items-start gap-3 p-5 sm:p-6`}>
          <h2 ref={doneRef} tabIndex={-1} className="font-display text-2xl font-extrabold text-foreground outline-none">
            {fill(text.doneTitle, { time: formatMatchTime(done.ms) })}
          </h2>
          <p className="text-base text-muted-foreground">{text.doneLead}</p>
          {done.wrong > 0 && <p className="text-sm text-muted-foreground">{fill(text.penaltyLine, { n: done.wrong })}</p>}
          <p className="text-base font-semibold text-foreground" data-match="best">
            {done.newBest ? text.newBest : done.best !== null ? fill(text.notBest, { best: formatMatchTime(done.best) }) : text.bestNotKept}
          </p>
          <div className="flex flex-wrap gap-3">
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
      </div>
    );
  }

  const elapsed = startedAt === null ? 0 : Math.max(0, now - startedAt);
  const shown = elapsed + state.wrong * WRONG_PENALTY_MS;

  return (
    <div className="flex flex-col gap-4" data-match="player">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-sm font-semibold text-foreground">
          <span className="text-muted-foreground">{text.timeLabel}: </span>
          <span className="tabular-nums" data-match="time">
            {formatMatchTime(shown)}
          </span>
          {state.wrong > 0 && <span className="text-destructive-text"> · {fill(text.penalty, { n: state.wrong })}</span>}
        </p>
        <p className="text-sm text-muted-foreground">{best === null ? text.noBest : fill(text.best, { best: formatMatchTime(best) })}</p>
      </div>

      <div role="group" aria-label={text.boardLabel} className={`${PAPER_PANEL_CLASS} grid grid-cols-2 gap-x-3 gap-y-2 p-3 sm:gap-x-6 sm:p-5`}>
        <h2 lang="en" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {text.englishColumn}
        </h2>
        <h2 lang="ru" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {text.russianColumn}
        </h2>
        <ul className="col-start-1 flex flex-col gap-2" data-match="left">
          {board.left.map((id) => {
            const matched = state.matched.includes(id);
            const selected = state.selected === id;
            const missed = miss?.left === id;
            return (
              <li key={id}>
                <button
                  ref={(el) => {
                    leftRefs.current[id] = el;
                  }}
                  type="button"
                  lang="en"
                  disabled={matched}
                  aria-pressed={selected}
                  data-pair={id}
                  onClick={(e) => press("left", id, e.timeStamp)}
                  className={`${TILE_CLASS} break-words ${matched ? TILE_MATCHED_CLASS : selected ? TILE_SELECTED_CLASS : missed ? TILE_MISS_CLASS : ""}`}
                >
                  {pairOf.get(id)?.phrase}
                </button>
              </li>
            );
          })}
        </ul>
        <ul className="col-start-2 row-start-2 flex flex-col gap-2" data-match="right">
          {board.right.map((id) => {
            const matched = state.matched.includes(id);
            const missed = miss?.right === id;
            return (
              <li key={id}>
                <button type="button" lang="ru" disabled={matched} data-pair={id} onClick={(e) => press("right", id, e.timeStamp)} className={`${TILE_CLASS} break-words ${matched ? TILE_MATCHED_CLASS : missed ? TILE_MISS_CLASS : ""}`}>
                  {pairOf.get(id)?.translation}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <p role="status" aria-live="polite" className="min-h-6 break-words text-sm font-semibold text-muted-foreground">
        {say || text.hint}
      </p>
    </div>
  );
}
