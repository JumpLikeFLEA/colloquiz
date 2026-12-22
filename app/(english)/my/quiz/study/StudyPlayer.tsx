"use client";

import Link from "next/link";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { answer, boxAfter, flip, nextRound, startStudy, type StudyCard, type StudySentence, type StudyState } from "@/lib/quiz/study";
import { OFFSET_CTA_CLASS, OUTLINE_CTA_CLASS } from "../../../surfaceClasses";
import { saveStudyBox } from "./studyAction";
import { VocabPlayButton } from "@/app/components/VocabPlayButton";

/** The strings the player shows, already resolved on the server (templates carry `{round}`, `{n}`, `{m}`, `{list}`). */
export type StudyPlayerText = {
  flipHint: string;
  flipLabel: string;
  sideBack: string;
  learning: string;
  know: string;
  round: string;
  position: string;
  saveFailed: string;
  roundDone: string;
  stillLearning: string;
  startRound: string;
  doneTitle: string;
  doneLead: string;
  studyAgain: string;
  takeTest: string;
  backToQuiz: string;
  progressLabel: string;
  /** VOC-004: ▶'s name on the front. */
  play: string;
};

type Act = { type: "flip" } | { type: "answer"; known: boolean } | { type: "next"; seed: string };

function reduce(s: StudyState, a: Act): StudyState {
  if (a.type === "flip") return flip(s);
  return a.type === "answer" ? answer(s, a.known) : nextRound(s, a.seed);
}

const sentenceText = (s: StudySentence): string => ("text" in s ? s.text : s.before + s.hit + s.after);
const fill = (t: string, vars: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));

/** One face of the card: both share one grid cell, so the card is as tall as the taller face. */
const FACE_CLASS =
  "flex flex-col items-center justify-center rounded-2xl border-2 border-ink px-5 pb-8 pt-16 text-center backface-hidden [grid-area:1/1] sm:px-8";
/** The two cards of the stack behind; the canvas's light violet is --brand mixed into the card, so it stays opaque. */
const STACK_CLASS = "absolute inset-0 rounded-2xl border-2 border-ink";
/** The yellow panel the round pause and the end share (Match's end card, 0347). */
const PANEL_CLASS =
  "flex min-h-72 flex-col items-center justify-center gap-3 rounded-2xl border-2 border-ink bg-highlight px-5 py-8 text-center text-highlight-foreground shadow-offset sm:min-h-80 sm:px-8 sm:py-10";
/** The display face is wide: a long phrase or translation steps down a size so it stays a few lines at 360px. */
const PHRASE_SIZE = (t: string) => (t.length > 24 ? "text-2xl sm:text-4xl lg:text-5xl" : "text-3xl sm:text-5xl lg:text-6xl");
const TRANSLATION_SIZE = (t: string) => (t.length > 40 ? "text-xl sm:text-2xl lg:text-3xl" : "text-2xl sm:text-3xl lg:text-4xl");
const KEY_BADGE_CLASS = "hidden size-6 items-center justify-center rounded-md text-sm font-semibold sm:inline-flex";

/**
 * VOC-008 (docs/decisions/0342), redesigned by VIS-011 (0345, 0348) to the owner's canvas — Study's
 * cards. The front is the phrase with its lesson sentence (the phrase marked) and the source pill;
 * the back is the translation, the meaning and a second example. Two cards are stacked behind while
 * more remain. The deck and its order come from the server; the round machine is lib/quiz/study.ts.
 * Each answer moves the card on at once and writes the word's box in the background
 * (`saveStudyBox`), so reloading mid-round resumes with the cards still at box 0.
 *
 * Keyboard: Space or Enter flips (natively on the focused card, by the window handler elsewhere),
 * 1 answers "Still learning" and 2 "Know it", once the card is flipped; focus returns to the card
 * after an answer. The card's name is the side shown, and a polite status region announces the
 * back when it appears. The flip turns in 3D only under `prefers-reduced-motion: no-preference`.
 * VOC-004 (0350): ▶ sits on the front's top right (0348) while the card shows its front and the
 * word has a clip; nothing otherwise (0345). It is the card's sibling, not inside it, so a tap
 * plays and never flips, and Space or Enter on it are its own (the key handler skips buttons).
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
  const panelHeadingRef = useRef<HTMLHeadingElement>(null);
  const answeredRef = useRef(false);
  const current = state.queue[0] as StudyCard | undefined;
  const playing = !state.done && !state.roundOver && current !== undefined;

  const respond = useCallback(
    (known: boolean) => {
      if (!playing || !current || !state.flipped) return;
      // A reload after the first answer resumes with the cards still being learned, not the whole deck.
      window.history.replaceState(null, "", resumeHref);
      void saveStudyBox(current.id, boxAfter(known, current.box)).then((ok) => {
        if (!ok) setFailed(true);
      });
      answeredRef.current = true;
      dispatch({ type: "answer", known });
    },
    [playing, current, state.flipped, resumeHref],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (e.key === "1") respond(false);
      else if (e.key === "2") respond(true);
      // On a button or a link, Space and Enter are that control's own (the card flips itself).
      else if ((e.key === " " || e.key === "Enter") && playing && !(t && /^(BUTTON|A)$/.test(t.tagName))) {
        e.preventDefault();
        dispatch({ type: "flip" });
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [respond, playing]);

  // After an answer, or a new round, the card takes focus; the pause and the end give it to their heading.
  useEffect(() => {
    if (state.done || state.roundOver) panelHeadingRef.current?.focus();
    else if (answeredRef.current || document.activeElement === document.body) cardRef.current?.focus({ preventScroll: true });
    answeredRef.current = false;
  }, [state.done, state.roundOver, state.queue]);

  const answered = state.results.length;
  const left = state.queue.length - 1;
  const showPlay = Boolean(current?.audioKey) && !state.flipped;

  return (
    <div className="flex flex-col gap-6" data-study={state.done ? "done" : state.roundOver ? "round-over" : "player"}>
      <div
        role="group"
        aria-label={text.progressLabel}
        className="grid grid-cols-[auto_1fr_auto] items-center gap-3 text-sm font-semibold text-muted-foreground sm:text-base"
      >
        <span>{fill(text.round, { round: state.round })}</span>
        <span aria-hidden="true" className="flex min-w-0 flex-wrap justify-center gap-1.5 sm:gap-2" data-study="dots">
          {Array.from({ length: state.roundSize }, (_, k) => (
            <span
              key={k}
              className={`h-3 rounded-full border-2 border-ink ${k === answered && playing ? "w-8" : "w-3"} ${
                k < answered ? (state.results[k] ? "bg-brand" : "bg-highlight") : "bg-card"
              }`}
            />
          ))}
        </span>
        <span className="tabular-nums" data-study="count">
          {fill(text.position, { n: Math.min(answered + 1, state.roundSize), m: state.roundSize })}
        </span>
      </div>

      {playing && current ? (
        <>
          <div className="relative">
            {left > 1 && <div aria-hidden="true" className={`${STACK_CLASS} translate-x-0.5 translate-y-[5px] rotate-[1.5deg] bg-highlight`} />}
            {left > 0 && (
              <div aria-hidden="true" className={`${STACK_CLASS} -translate-x-0.5 translate-y-[5px] -rotate-[1.2deg] bg-[color-mix(in_oklab,var(--brand)_35%,var(--card))]`} />
            )}
            <button
              ref={cardRef}
              type="button"
              onClick={() => dispatch({ type: "flip" })}
              aria-label={
                state.flipped
                  ? [current.translation, current.meaning, current.example].filter(Boolean).join(". ")
                  : [current.phrase, current.sentence && sentenceText(current.sentence), text.flipLabel].filter(Boolean).join(". ")
              }
              data-side={state.flipped ? "back" : "front"}
              className="relative block w-full rounded-2xl text-foreground outline-none perspective-[2200px] focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-4 focus-visible:ring-offset-paper"
            >
              <span
                // A new card is a new face: it starts on the front with no turn, so the next card's back is never shown on the way (the canvas's `anim: false`).
                key={`${state.round}:${answered}`}
                className={`grid min-h-72 w-full transform-3d sm:min-h-80 motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-[cubic-bezier(.3,.8,.3,1)] ${
                  state.flipped ? "rotate-y-180" : ""
                }`}
              >
                <span aria-hidden={state.flipped} className={`${FACE_CLASS} gap-5 bg-card`} data-face="front">
                  <span lang="en" className={`max-w-full break-words font-display font-extrabold leading-[1.1] tracking-tight ${PHRASE_SIZE(current.phrase)}`}>
                    {current.phrase}
                  </span>
                  {current.sentence && (
                    <span lang="en" className="max-w-full break-words text-lg leading-normal text-muted-foreground sm:text-xl" data-study="sentence">
                      {"text" in current.sentence ? (
                        current.sentence.text
                      ) : (
                        <>
                          {current.sentence.before}
                          <mark className="rounded-sm border-b-[3px] border-brand bg-brand-subtle px-1 font-semibold text-foreground">{current.sentence.hit}</mark>
                          {current.sentence.after}
                        </>
                      )}
                    </span>
                  )}
                </span>
                <span aria-hidden={!state.flipped} className={`${FACE_CLASS} rotate-y-180 gap-3 bg-brand-subtle`} data-face="back">
                  <span lang="ru" className={`max-w-full break-words font-display font-extrabold leading-tight tracking-tight ${TRANSLATION_SIZE(current.translation)}`}>
                    {current.translation}
                  </span>
                  {current.meaning && (
                    <span lang="en" className="max-w-full break-words text-base leading-normal text-muted-foreground sm:text-lg" data-study="meaning">
                      {current.meaning}
                    </span>
                  )}
                  {current.example && (
                    <span
                      lang="en"
                      className="mt-2 max-w-full break-words rounded-xl border-2 border-ink bg-card px-4 py-2.5 text-base font-medium leading-snug sm:px-5 sm:text-lg"
                      data-study="example"
                    >
                      {current.example}
                    </span>
                  )}
                </span>
              </span>
            </button>
            {current.source && (
              <span
                className={`pointer-events-none absolute left-4 top-4 truncate rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-paper sm:left-5 sm:top-5 sm:text-sm ${
                  showPlay ? "max-w-[calc(100%-6rem)]" : "max-w-[calc(100%-2rem)]"
                }`}
                data-study="source"
              >
                {current.source}
              </span>
            )}
            {showPlay && (
              <VocabPlayButton audioKey={current.audioKey} label={`${text.play}: ${current.phrase}`} className="absolute right-3 top-3 sm:right-4 sm:top-4" />
            )}
          </div>
          <p className="sr-only" role="status" aria-live="polite">
            {state.flipped ? `${text.sideBack}: ${[current.translation, current.meaning, current.example].filter(Boolean).join(". ")}` : ""}
          </p>

          <div className="flex min-h-14 items-center justify-center">
            {state.flipped ? (
              <div className="grid w-full grid-cols-2 gap-3 sm:flex sm:w-auto sm:gap-4" data-study="answers">
                <button type="button" onClick={() => respond(false)} className={`${OUTLINE_CTA_CLASS} w-full sm:min-w-52`}>
                  {text.learning}
                  <span aria-hidden="true" className={`${KEY_BADGE_CLASS} bg-muted`}>
                    1
                  </span>
                </button>
                <button type="button" onClick={() => respond(true)} className={`${OFFSET_CTA_CLASS} w-full justify-center sm:min-w-52`}>
                  {text.know}
                  <span aria-hidden="true" className={`${KEY_BADGE_CLASS} bg-card text-foreground`}>
                    2
                  </span>
                </button>
              </div>
            ) : (
              <p className="text-center text-sm text-muted-foreground sm:text-base">{text.flipHint}</p>
            )}
          </div>
        </>
      ) : state.roundOver ? (
        <div className={PANEL_CLASS} data-study="round-panel">
          <h2 ref={panelHeadingRef} tabIndex={-1} className="font-display text-3xl font-extrabold leading-tight tracking-tight outline-none sm:text-4xl">
            {fill(text.roundDone, { round: state.round })}
          </h2>
          <p lang="en" className="max-w-xl break-words text-base sm:text-lg">
            {fill(text.stillLearning, { list: state.retry.map((c) => c.phrase).join(", ") })}
          </p>
          <button type="button" onClick={() => dispatch({ type: "next", seed })} className={`${OFFSET_CTA_CLASS} mt-3`}>
            {fill(text.startRound, { round: state.round + 1 })}
          </button>
        </div>
      ) : (
        <div className={PANEL_CLASS} data-study="end">
          <h2 ref={panelHeadingRef} tabIndex={-1} className="font-display text-3xl font-extrabold leading-tight tracking-tight outline-none sm:text-4xl">
            {text.doneTitle}
          </h2>
          <p className="max-w-xl text-base sm:text-lg">{text.doneLead}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-3">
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
        </div>
      )}
      {failed && (
        <p role="alert" className="text-sm font-semibold text-destructive-text">
          {text.saveFailed}
        </p>
      )}
    </div>
  );
}
