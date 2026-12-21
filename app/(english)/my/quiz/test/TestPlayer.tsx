"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { typedIsRight, type TestQuestion } from "@/lib/quiz/test";
import { OFFSET_CTA_CLASS, OUTLINE_CTA_CLASS, PAPER_PANEL_CLASS } from "../../../surfaceClasses";
import type { TestStrings } from "./testCopy";

type Result = { q: TestQuestion; response: string; correct: boolean };

const fill = (t: string, v: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));

/** What the right answer is, as the feedback names it. */
const rightAnswer = (q: TestQuestion): string => (q.kind === "tf" ? q.translation : q.answer);

function judge(q: TestQuestion, response: string): boolean {
  if (q.kind === "pick") return response === q.answer;
  if (q.kind === "tf") return response === String(q.truth);
  return typedIsRight(response, q.answer);
}

const OPTION_CLASS =
  "flex min-h-12 w-full items-center rounded-xl border-2 border-ink bg-card px-4 py-3 text-left text-base font-semibold text-foreground outline-none transition-colors hover:bg-brand-subtle focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-default disabled:hover:bg-card";

/**
 * VOC-009 (docs/decisions/0343) — the Test's player. The questions come from the server (a seeded
 * test, lib/quiz/test.ts); this holds only the run in progress, in memory: nothing is written
 * anywhere and no box moves. Each answer is checked at once and shows its feedback box, then Next.
 * A pick or true-or-false answer is one tap on a native button; a typed answer is a text input with
 * Check (Enter submits). Focus goes to the question when it appears and to Next after a check, and a
 * polite status region announces the verdict.
 */
export function TestPlayer({ questions, text, hubHref, againHref, studyHref }: { questions: TestQuestion[]; text: TestStrings; hubHref: string; againHref: string; studyHref: string }) {
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<Result[]>([]);
  const [checked, setChecked] = useState<Result | null>(null);
  const [typed, setTyped] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const scoreRef = useRef<HTMLHeadingElement>(null);
  const q = questions[index] as TestQuestion | undefined;
  const finished = index >= questions.length;

  useEffect(() => {
    if (finished) scoreRef.current?.focus();
    else if (inputRef.current) inputRef.current.focus();
    else headingRef.current?.focus();
  }, [index, finished]);
  useEffect(() => {
    if (checked) nextRef.current?.focus();
  }, [checked]);

  function check(response: string) {
    if (!q || checked) return;
    const r = { q, response, correct: judge(q, response) };
    setChecked(r);
    setResults((prev) => [...prev, r]);
  }
  function next() {
    setChecked(null);
    setTyped("");
    setIndex((i) => i + 1);
  }

  if (finished || !q) {
    const score = results.filter((r) => r.correct).length;
    const wrong = results.filter((r) => !r.correct);
    return (
      <div className="flex flex-col gap-4" data-test="done">
        <div className={`${PAPER_PANEL_CLASS} flex flex-col items-start gap-4 p-5 sm:p-6`}>
          <h2 ref={scoreRef} tabIndex={-1} className="font-display text-2xl font-extrabold text-foreground outline-none">
            {fill(text.scoreTitle, { n: score, m: questions.length })}
          </h2>
          <p className="text-base text-muted-foreground">{text.scoreLead}</p>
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
        {wrong.length > 0 && (
          <section className={`${PAPER_PANEL_CLASS} flex flex-col gap-3 p-5 sm:p-6`} aria-labelledby="test-review">
            <h2 id="test-review" className="font-display text-xl font-extrabold text-foreground">
              {text.reviewTitle}
            </h2>
            <ul className="flex flex-col divide-y divide-border">
              {wrong.map((r) => (
                <li key={r.q.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                  <span className="break-words text-base font-semibold text-foreground">{summary(r.q)}</span>
                  <span className="break-words text-sm text-muted-foreground">
                    {text.yourAnswer}: <s className="text-destructive-text">{shownResponse(r, text)}</s>
                  </span>
                  <span className="break-words text-sm font-semibold text-brand-text">{rightAnswer(r.q)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    );
  }

  const isLast = index === questions.length - 1;
  const heading = q.kind === "pick" ? (q.direction === "en_ru" ? text.pickEnRu : text.pickRuEn) : q.kind === "gap" ? text.gap : q.kind === "type" ? text.type : text.tf;

  return (
    <div className="flex flex-col gap-4" data-test="player" data-kind={q.kind}>
      <div className="text-sm font-semibold text-muted-foreground">{fill(text.progress, { n: index + 1, m: questions.length })}</div>

      <div className={`${PAPER_PANEL_CLASS} flex flex-col gap-5 p-5 sm:p-6`}>
        <h2 ref={headingRef} tabIndex={-1} className="text-sm font-semibold uppercase tracking-wide text-muted-foreground outline-none">
          {heading}
        </h2>

        {q.kind === "pick" && (
          <>
            <p lang={q.direction === "en_ru" ? "en" : "ru"} className="break-words font-display text-3xl font-extrabold leading-tight text-foreground">
              {q.prompt}
            </p>
            <div role="group" aria-label={text.optionsLabel} className="flex flex-col gap-2">
              {q.options.map((o) => {
                const mark = checked ? (o === q.answer ? "border-brand bg-brand-subtle" : o === checked.response ? "border-destructive bg-destructive-subtle" : "") : "";
                return (
                  <button key={o} type="button" disabled={checked !== null} onClick={() => check(o)} lang={q.direction === "en_ru" ? "ru" : "en"} className={`${OPTION_CLASS} break-words ${mark}`}>
                    {o}
                  </button>
                );
              })}
            </div>
          </>
        )}

        {q.kind === "tf" && (
          <>
            <p className="break-words font-display text-3xl font-extrabold leading-tight text-foreground">
              <span lang="en">{q.phrase}</span> = <span lang="ru">{q.shown}</span>
            </p>
            <div className="grid grid-cols-2 gap-3">
              {[true, false].map((v) => {
                const mark = checked ? (v === q.truth ? "border-brand bg-brand-subtle" : String(v) === checked.response ? "border-destructive bg-destructive-subtle" : "") : "";
                return (
                  <button key={String(v)} type="button" disabled={checked !== null} onClick={() => check(String(v))} className={`${OPTION_CLASS} justify-center ${mark}`}>
                    {v ? text.trueLabel : text.falseLabel}
                  </button>
                );
              })}
            </div>
          </>
        )}

        {(q.kind === "gap" || q.kind === "type") && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!checked) check(typed);
            }}
          >
            {q.kind === "gap" ? (
              <>
                <p lang="en" className="break-words font-display text-2xl font-extrabold leading-snug text-foreground sm:text-3xl">
                  {q.before}
                  <span className="inline-block min-w-16 border-b-4 border-ink align-baseline" aria-label="___">
                    {checked ? <span className="px-1 text-brand-text">{q.answer}</span> : " "}
                  </span>
                  {q.after}
                </p>
                <p lang="ru" className="break-words text-base text-muted-foreground">
                  {fill(text.gapHint, { hint: q.hint })}
                </p>
              </>
            ) : (
              <p lang="ru" className="break-words font-display text-3xl font-extrabold leading-tight text-foreground">
                {q.prompt}
              </p>
            )}
            <label className="flex flex-col gap-1.5 text-sm font-semibold text-muted-foreground">
              {text.answerLabel}
              <input
                ref={inputRef}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                readOnly={checked !== null}
                lang="en"
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                maxLength={200}
                className="min-h-12 w-full rounded-xl border-2 border-ink bg-card px-4 py-3 text-base text-foreground outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
              />
            </label>
            {!checked && (
              <button type="submit" className={`${OFFSET_CTA_CLASS} w-full justify-center sm:w-auto`}>
                {text.check}
              </button>
            )}
          </form>
        )}
      </div>

      <div role="status" aria-live="polite">
        {checked && (
          <div className={`${PAPER_PANEL_CLASS} flex flex-col gap-2 p-4 ${checked.correct ? "bg-brand-subtle" : "bg-destructive-subtle"}`} data-test="feedback" data-correct={checked.correct}>
            {checked.correct ? (
              <p className="text-base font-semibold text-foreground">{text.right}</p>
            ) : (
              <>
                {(q.kind === "gap" || q.kind === "type") && (
                  <p className="break-words text-sm text-muted-foreground">
                    {text.yourAnswer}: <s className="text-destructive-text">{shownResponse(checked, text)}</s>
                  </p>
                )}
                <p className="break-words text-base font-semibold text-foreground">
                  {q.kind === "tf" ? fill(text.wrongTf, { phrase: q.phrase, answer: q.translation }) : fill(text.wrongAnswer, { answer: rightAnswer(q) })}
                </p>
                {q.kind === "gap" && (
                  <p lang="en" className="break-words text-sm text-muted-foreground">
                    {q.before}
                    <strong className="text-foreground">{q.answer}</strong>
                    {q.after}
                  </p>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {checked && (
        <button ref={nextRef} type="button" onClick={next} className={`${OFFSET_CTA_CLASS} w-full justify-center sm:w-auto sm:self-end`}>
          {isLast ? text.seeScore : text.next}
        </button>
      )}
    </div>
  );
}

/** The question as one line, for the review list. */
function summary(q: TestQuestion): string {
  if (q.kind === "pick") return q.prompt;
  if (q.kind === "tf") return `${q.phrase} = ${q.shown}`;
  if (q.kind === "gap") return `${q.before}___${q.after}`;
  return q.prompt;
}

function shownResponse(r: Result, text: TestStrings): string {
  if (r.q.kind === "tf") return r.response === "true" ? text.trueLabel : text.falseLabel;
  return r.response.trim() === "" ? text.empty : r.response;
}
