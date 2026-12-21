"use client";

import Link from "next/link";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { answer, boxAfter, flip, startStudy, type StudyCard, type StudyState } from "@/lib/quiz/study";
import { OFFSET_CTA_CLASS, OUTLINE_CTA_CLASS, PAPER_PANEL_CLASS } from "../../../surfaceClasses";
import { saveStudyBox } from "./studyAction";

/** The strings the player shows, already resolved on the server (templates carry `{round}`, `{n}`, `{m}`). */
export type StudyPlayerText = {
  flipHint: string;
  sideFront: string;
  sideBack: string;
  learning: string;
  know: string;
  round: string;
  position: string;
  keys: string;
  saveFailed: string;
  studyAgain: string;
  takeTest: string;
  backToQuiz: string;
  doneLead: string;
  doneTitle: string;
  progressLabel: string;
};

type Act = { type: "flip" } | { type: "answer"; known: boolean; seed: string };

function reduce(s: StudyState, a: Act): StudyState {
  return a.type === "flip" ? flip(s) : answer(s, a.known, a.seed);
}

/**
 * VOC-008 (docs/decisions/0342) — Study's flip cards. The deck and its order come from the server
 * (a seeded order, the same on a reload); the round machine is lib/quiz/study.ts. Each answer moves
 * the card on at once and writes the word's box in the background (`saveStudyBox`), so reloading
 * mid-round resumes with the cards still at box 0.
 *
 * Keyboard: Space flips (natively, on the focused card), 1 answers "Still learning" and 2 "Know it",
 * once the card is flipped. Only the side being shown is in the page, and a polite status region
 * announces the back when it appears.
 */
export function StudyPlayer({
  deck,
  seed,
  text,
  hubHref,
  againHref,
  testHref,
  resumeHref,
}: {
  deck: StudyCard[];
  seed: string;
  text: StudyPlayerText;
  hubHref: string;
  againHref: string;
  testHref: string | null;
  /** The URL a reload should come back to: the same filter, without `again`. */
  resumeHref: string;
}) {
  const [state, dispatch] = useReducer(reduce, deck, startStudy);
  const [failed, setFailed] = useState(false);
  const cardRef = useRef<HTMLButtonElement>(null);
  const doneHeadingRef = useRef<HTMLHeadingElement>(null);
  const current = state.queue[0] as StudyCard | undefined;

  const respond = useCallback(
    (known: boolean) => {
      if (!current || !state.flipped) return;
      // A reload after the first answer resumes with the cards still being learned, not the whole deck.
      window.history.replaceState(null, "", resumeHref);
      void saveStudyBox(current.id, boxAfter(known, current.box)).then((ok) => {
        if (!ok) setFailed(true);
      });
      dispatch({ type: "answer", known, seed });
    },
    [current, state.flipped, resumeHref, seed],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (e.key === "1") respond(false);
      else if (e.key === "2") respond(true);
      else if (e.key === " " && !state.flipped && t && !/^(BUTTON|A)$/.test(t.tagName)) {
        e.preventDefault();
        dispatch({ type: "flip" });
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [respond, state.flipped]);

  // After an answer the card that had focus keeps it (the answer buttons unmount); at the end the heading takes it.
  useEffect(() => {
    if (state.done) doneHeadingRef.current?.focus();
    else if (document.activeElement === document.body) cardRef.current?.focus();
  }, [state.done, state.queue, state.round]);

  if (state.done || !current) {
    return (
      <div className={`${PAPER_PANEL_CLASS} flex flex-col items-start gap-4 p-5 sm:p-6`} data-study="done">
        <h2 ref={doneHeadingRef} tabIndex={-1} className="font-display text-2xl font-extrabold text-foreground outline-none">
          {text.doneTitle}
        </h2>
        <p className="text-base text-muted-foreground">{text.doneLead}</p>
        <div className="flex flex-wrap gap-3">
          <Link href={againHref} prefetch={false} className={OFFSET_CTA_CLASS}>
            {text.studyAgain}
          </Link>
          {testHref && (
            <Link href={testHref} prefetch={false} className={OUTLINE_CTA_CLASS}>
              {text.takeTest}
            </Link>
          )}
          <Link href={hubHref} prefetch={false} className={OUTLINE_CTA_CLASS}>
            {text.backToQuiz}
          </Link>
        </div>
        {failed && (
          <p role="alert" className="text-sm font-semibold text-destructive">
            {text.saveFailed}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4" data-study="player">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-muted-foreground" aria-label={text.progressLabel}>
        <span>{text.round.replace("{round}", String(state.round))}</span>
        <span>{text.position.replace("{n}", String(state.roundSize - state.queue.length + 1)).replace("{m}", String(state.roundSize))}</span>
      </div>

      <button
        ref={cardRef}
        type="button"
        onClick={() => dispatch({ type: "flip" })}
        data-side={state.flipped ? "back" : "front"}
        className={`${PAPER_PANEL_CLASS} flex min-h-56 w-full flex-col items-center justify-center gap-3 p-6 text-center outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-paper`}
      >
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{state.flipped ? text.sideBack : text.sideFront}</span>
        <span lang={state.flipped ? "ru" : "en"} className="break-words font-display text-3xl font-extrabold leading-tight text-foreground sm:text-4xl">
          {state.flipped ? current.translation : current.phrase}
        </span>
      </button>
      <p className="sr-only" role="status" aria-live="polite">
        {state.flipped ? `${text.sideBack}: ${current.translation}` : ""}
      </p>

      {state.flipped ? (
        <div className="grid grid-cols-2 gap-3" data-study="answers">
          <button type="button" onClick={() => respond(false)} className={`${OUTLINE_CTA_CLASS} w-full`}>
            {text.learning}
          </button>
          <button type="button" onClick={() => respond(true)} className={`${OFFSET_CTA_CLASS} w-full justify-center`}>
            {text.know}
          </button>
        </div>
      ) : (
        <p className="text-center text-sm text-muted-foreground">{text.flipHint}</p>
      )}
      <p className="hidden text-center text-xs text-muted-foreground sm:block">{text.keys}</p>
      {failed && (
        <p role="alert" className="text-sm font-semibold text-destructive">
          {text.saveFailed}
        </p>
      )}
    </div>
  );
}
