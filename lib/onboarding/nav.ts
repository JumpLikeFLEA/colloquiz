/**
 * Where each answer link and button on /start goes (ONB-002, docs/decisions/0257).
 * The answers live in the URL (url.ts); this adds the three control params the
 * pages use and nothing else:
 *
 *   q   a step number (1-based) to show instead of the next unanswered one, so
 *       Back and "change my answer" keep every other answer in the URL.
 *   s   marks a Q1 form submission, so zero or three picks can be told apart
 *       from a first visit and the error shown with the picks kept.
 *   og  the goals the page had BEFORE that submission (the checkboxes replace
 *       `g`), so the Q1 handler can carry over the Q3 answers that still apply.
 *
 * `parseAnswers` ignores all three (unknown keys are not the quiz's).
 */
import { branchesAsked, levelOf, nextStep, type Answers, type FlowPosition, type Step } from "./flow";
import { withLevel } from "./url";
import { encodeAnswers } from "./url";
import type { GoalKey } from "./routes";

export const START_PATH = "/start";
export const VIEW_PARAM = "q";
export const SUBMIT_PARAM = "s";
export const PREV_GOALS_PARAM = "og";

/** `/start?...` for the answers, optionally showing step `view` (1-based). */
export function startHref(answers: Answers, view?: number): string {
  const params = encodeAnswers(answers);
  if (view !== undefined) params.set(VIEW_PARAM, String(view));
  const qs = params.toString();
  return qs ? `${START_PATH}?${qs}` : START_PATH;
}

/** The step to render: the requested earlier step when it is one the answers reach, else the resume point. */
export function viewedStep(answers: Answers, requested: string | null | undefined): FlowPosition {
  const position = nextStep(answers);
  if (requested === null || requested === undefined || !/^[1-9]$/.test(requested)) return position;
  const n = Number(requested);
  // A done position reaches every step; an unfinished one reaches steps up to the one it is asking.
  const reach = position.step.kind === "done" ? position.total : position.number;
  if (n > reach || (position.step.kind !== "done" && n === position.number)) return position;
  const step = stepNumbered(answers, n);
  return step ? { step, number: n, total: position.total } : position;
}

function stepNumbered(answers: Answers, n: number): Step | null {
  if (n === 1) return { kind: "goals" };
  if (n === 2) return { kind: "level" };
  const level = answers.level === undefined ? undefined : levelOf(answers.level);
  if (!level) return null;
  const asked = branchesAsked(answers.goals ?? [], level)[n - 3];
  return asked ? { kind: "branch", ...asked } : null;
}

/** The link behind a single-choice answer on Q2: later answers that no longer apply are dropped. */
export function levelAnswerHref(answers: Answers, index: number): string {
  return startHref(withLevel(answers, index));
}

/** The link behind a single-choice answer on a Q3. */
export function branchAnswerHref(answers: Answers, goal: GoalKey, index: number): string {
  return startHref({ ...answers, branch: { ...answers.branch, [goal]: index } });
}
