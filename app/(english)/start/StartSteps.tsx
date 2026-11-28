import Link from "next/link";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { nextStep, type Answers, type FlowPosition } from "@/lib/onboarding/flow";
import { PREV_GOALS_PARAM, SUBMIT_PARAM, START_PATH, branchAnswerHref, levelAnswerHref, startHref } from "@/lib/onboarding/nav";
import { GOALS, type BranchKey, type GoalKey } from "@/lib/onboarding/routes";
import { HERO_ENTER_CLASS, OFFSET_CTA_CLASS, OUTLINE_CTA_CLASS, PAPER_PANEL_CLASS, PAPER_PILL_HIGHLIGHT_CLASS } from "../surfaceClasses";
import { fill, quoted, type StartCopy } from "./startCopy";

/**
 * ONB-002 (docs/decisions/0257) — the quiz's questions. Server Components only:
 * Q1 is a GET form, Q2 and every Q3 are plain links, so there is no client JS
 * and every answer is in the URL (a reload, Back, or an in-app browser that
 * drops the tab all keep it). The picked state is a check mark and
 * `aria-current`, never colour alone. Every row is at least 56px tall.
 */

const ROW_CLASS =
  "group flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 border-ink bg-card p-4 text-left text-base font-medium text-foreground outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-paper";

export function StepHeader({ copy, position, goalLabel }: { copy: StartCopy; position: FlowPosition; goalLabel?: string }) {
  const label = goalLabel
    ? fill(copy.stepLabelGoal, { n: position.number, goal: goalLabel })
    : fill(copy.stepLabel, { n: position.number });
  return (
    <div className={`${HERO_ENTER_CLASS} flex flex-col items-start gap-3`}>
      <span className={`${PAPER_PILL_HIGHLIGHT_CLASS} max-w-full text-left [overflow-wrap:anywhere]`}>{label}</span>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={1}
        aria-valuemax={position.total}
        aria-valuenow={position.number}
        className="flex w-full max-w-xs gap-1.5"
      >
        {Array.from({ length: position.total }, (_, i) => (
          <span
            key={i}
            aria-hidden="true"
            className={`h-2.5 flex-1 rounded-full border-2 border-ink ${i < position.number ? "bg-brand" : "bg-card"}`}
          />
        ))}
      </div>
    </div>
  );
}

function ErrorLine({ id, children }: { id: string; children: string }) {
  return (
    <p id={id} role="alert" className="rounded-xl border border-destructive-border bg-destructive-subtle px-4 py-3 text-sm font-medium text-destructive-text">
      {children}
    </p>
  );
}

/** Back, and, on a step that already has an answer, a way forward without re-answering. */
function StepNav({ copy, answers, number, answered }: { copy: StartCopy; answers: Answers; number: number; answered: boolean }) {
  const last = nextStep(answers).step.kind === "done";
  return (
    <div className="flex flex-wrap gap-3">
      <Link href={startHref(answers, number - 1)} prefetch={false} className={OUTLINE_CTA_CLASS}>
        <ArrowLeft className="size-4" aria-hidden="true" />
        {copy.back}
      </Link>
      {answered ? (
        <Link href={startHref(answers)} prefetch={false} className={OFFSET_CTA_CLASS}>
          {last ? copy.showRoute : copy.next}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      ) : null}
    </div>
  );
}

/** The raw params a Q1 resubmit must carry: the old goals as `og`, the level and any per-goal answers. */
export interface Q1Carry {
  previousGoals: readonly string[];
  passthrough: readonly (readonly [string, string])[];
}

export function GoalsStep({
  copy,
  position,
  picks,
  error,
  carry,
}: {
  copy: StartCopy;
  position: FlowPosition;
  /** The goals ticked when the form renders: the saved answers, or what was just submitted. */
  picks: readonly GoalKey[];
  error: "none" | "tooMany" | null;
  carry: Q1Carry;
}) {
  const errorText = error === "none" ? copy.noGoal : error === "tooMany" ? copy.tooMany : null;
  return (
    <div className="flex flex-col gap-6">
      <StepHeader copy={copy} position={position} />
      <div className={`${HERO_ENTER_CLASS} flex flex-col gap-2`}>
        <h1 className="text-balance font-display text-3xl font-extrabold leading-tight tracking-tight text-foreground sm:text-4xl">
          {copy.introTitle}
        </h1>
        <p className="text-base text-muted-foreground sm:text-lg">{copy.introLine}</p>
      </div>
      <form method="get" action={START_PATH} className={`${PAPER_PANEL_CLASS} flex flex-col gap-4 p-4 sm:p-6`}>
        <input type="hidden" name={SUBMIT_PARAM} value="1" />
        {carry.previousGoals.map((g) => (
          <input key={`og-${g}`} type="hidden" name={PREV_GOALS_PARAM} value={g} />
        ))}
        {carry.passthrough.map(([k, v]) => (
          <input key={`${k}-${v}`} type="hidden" name={k} value={v} />
        ))}
        <fieldset className="flex flex-col gap-3" aria-describedby={errorText ? "q1-error" : undefined}>
          <legend className="mb-3 text-balance text-lg font-bold text-foreground sm:text-xl">
            {copy.q1.title} <span className="text-sm font-medium text-muted-foreground">({copy.q1.hint})</span>
          </legend>
          {GOALS.map((goal) => (
            <label
              key={goal}
              className={`${ROW_CLASS} cursor-pointer items-start has-[:checked]:bg-brand-subtle has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-paper`}
            >
              <input
                type="checkbox"
                name="g"
                value={goal}
                defaultChecked={picks.includes(goal)}
                className="mt-0.5 size-6 flex-none cursor-pointer accent-brand outline-none"
              />
              <span className="min-w-0 [overflow-wrap:anywhere]">{copy.q1.options[goal]}</span>
            </label>
          ))}
        </fieldset>
        {errorText ? <ErrorLine id="q1-error">{errorText}</ErrorLine> : null}
        <div className="flex flex-wrap gap-3">
          <button type="submit" className={OFFSET_CTA_CLASS}>
            {copy.next}
            <ArrowRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      </form>
    </div>
  );
}

function ChoiceRow({ href, picked, children }: { href: string; picked: boolean; children: string }) {
  return (
    <Link
      href={href}
      prefetch={false}
      aria-current={picked ? "true" : undefined}
      className={`${ROW_CLASS} ${picked ? "bg-brand-subtle" : ""}`}
    >
      <span
        aria-hidden="true"
        className={`flex size-6 flex-none items-center justify-center rounded-full border-2 border-ink ${picked ? "bg-brand text-white" : "bg-card"}`}
      >
        {picked ? <Check className="size-3.5" strokeWidth={3} /> : null}
      </span>
      <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
    </Link>
  );
}

export function LevelStep({
  copy,
  position,
  answers,
  error,
}: {
  copy: StartCopy;
  position: FlowPosition;
  answers: Answers;
  error: boolean;
}) {
  return (
    <div className="flex flex-col gap-6">
      <StepHeader copy={copy} position={position} />
      <div className={`${PAPER_PANEL_CLASS} flex flex-col gap-4 p-4 sm:p-6`}>
        <h1 className="text-balance text-lg font-bold text-foreground sm:text-xl">{copy.q2.title}</h1>
        <div className="flex flex-col gap-3">
          {copy.q2.options.map((text, i) => (
            <ChoiceRow key={text} href={levelAnswerHref(answers, i)} picked={answers.level === i}>
              {text}
            </ChoiceRow>
          ))}
        </div>
        {error ? <ErrorLine id="q2-error">{copy.noAnswer}</ErrorLine> : null}
        <StepNav copy={copy} answers={answers} number={position.number} answered={answers.level !== undefined} />
      </div>
    </div>
  );
}

export function BranchStep({
  copy,
  lang,
  position,
  answers,
  goal,
  branch,
  error,
}: {
  copy: StartCopy;
  lang: SurfaceLang;
  position: FlowPosition;
  answers: Answers;
  goal: GoalKey;
  branch: BranchKey;
  error: boolean;
}) {
  const q = copy.branches[branch];
  const picked = answers.branch?.[goal];
  return (
    <div className="flex flex-col gap-6">
      <StepHeader copy={copy} position={position} goalLabel={quoted(lang, copy.q1.options[goal])} />
      <div className={`${PAPER_PANEL_CLASS} flex flex-col gap-4 p-4 sm:p-6`}>
        <h1 className="text-balance text-lg font-bold text-foreground sm:text-xl">{q.title}</h1>
        <div className="flex flex-col gap-3">
          {q.options.map((text, i) => (
            <ChoiceRow key={text} href={branchAnswerHref(answers, goal, i)} picked={picked === i}>
              {text}
            </ChoiceRow>
          ))}
        </div>
        {error ? <ErrorLine id={`${branch}-error`}>{copy.noAnswer}</ErrorLine> : null}
        <StepNav copy={copy} answers={answers} number={position.number} answered={picked !== undefined} />
      </div>
    </div>
  );
}
