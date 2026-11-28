/**
 * Answers ⇄ search params (docs/onboarding-quiz.md, "The result": the answers
 * live in the URL). Shape, 1-based numbers as in the spec:
 *
 *   ?g=talk&g=work&l=2&talk=3&work=1
 *
 * `g` repeats because that is how a GET form submits two ticked checkboxes.
 * Parsing is strict: it never builds a complete answer set from partly valid
 * input, and resumes at the furthest step that is valid. Keys that are neither
 * `g`, `l` nor a goal name are ignored (a tracking parameter must not bounce a
 * learner back to Q1).
 */
import { branchesAsked, levelOf, nextStep, type Answers, type FlowPosition } from "./flow";
import { GOALS, LEVEL_BY_ANSWER, MAX_GOALS, branchAnswerCount, inListOrder, isGoalKey, type GoalKey } from "./routes";

export const GOALS_PARAM = "g";
export const LEVEL_PARAM = "l";

/** One digit, 1..9: no sign, no leading zero, no whitespace. */
const NUMBER_RE = /^[1-9]$/;

function parseNumber(raw: string, count: number): number | null {
  if (!NUMBER_RE.test(raw)) return null;
  const n = Number(raw) - 1;
  return n < count ? n : null;
}

export function encodeAnswers(answers: Answers): URLSearchParams {
  const params = new URLSearchParams();
  const goals = inListOrder(answers.goals ?? []);
  for (const g of goals) params.append(GOALS_PARAM, g);
  if (answers.level !== undefined) params.set(LEVEL_PARAM, String(answers.level + 1));
  for (const g of goals) {
    const a = answers.branch?.[g];
    if (a !== undefined) params.set(g, String(a + 1));
  }
  return params;
}

export interface ParsedAnswers {
  readonly answers: Answers;
  readonly position: FlowPosition;
}

function parsed(answers: Answers): ParsedAnswers {
  return { answers, position: nextStep(answers) };
}

export function parseAnswers(params: URLSearchParams): ParsedAnswers {
  const rawGoals = params.getAll(GOALS_PARAM);
  if (
    rawGoals.length === 0 ||
    rawGoals.length > MAX_GOALS ||
    new Set(rawGoals).size !== rawGoals.length ||
    !rawGoals.every(isGoalKey)
  ) {
    return parsed({});
  }
  const goals = inListOrder(rawGoals as GoalKey[]);

  const rawLevel = params.getAll(LEVEL_PARAM);
  const level = rawLevel.length === 1 ? parseNumber(rawLevel[0], LEVEL_BY_ANSWER.length) : null;
  if (level === null) return parsed({ goals });

  const asked = branchesAsked(goals, levelOf(level)!);
  const askedGoals = new Set(asked.map((a) => a.goal));
  // An answer the flow does not ask (a goal not chosen, or a branch this level
  // does not ask) makes the whole Q3 set suspect: resume at the first Q3, or at
  // Q2 when no Q3 is asked.
  const stray = GOALS.some((g) => !askedGoals.has(g) && params.has(g));
  if (stray) return parsed(asked.length > 0 ? { goals, level } : { goals });

  const branch: Partial<Record<GoalKey, number>> = {};
  for (const { goal, branch: key } of asked) {
    const raw = params.getAll(goal);
    const value = raw.length === 1 ? parseNumber(raw[0], branchAnswerCount(key)) : null;
    if (value === null) break; // missing or invalid: resume here
    branch[goal] = value;
  }
  return parsed({ goals, level, branch });
}

/** Changing the goals drops Q3 answers that no longer apply. */
export function withGoals(answers: Answers, goals: readonly GoalKey[]): Answers {
  return carryOver(answers, { goals: inListOrder(goals), level: answers.level });
}

/** Changing the level drops Q3 answers that no longer apply. */
export function withLevel(answers: Answers, level: number): Answers {
  return carryOver(answers, { goals: answers.goals, level });
}

function askedBranches(answers: Answers): Map<GoalKey, string> {
  const level = answers.level === undefined ? undefined : levelOf(answers.level);
  if (!level) return new Map();
  return new Map(branchesAsked(answers.goals ?? [], level).map((a) => [a.goal, a.branch]));
}

/**
 * Keeps a Q3 answer only when the same goal still asks the same branch
 * (travel's 3C and work's 3D at either level): the question is unchanged, so
 * is its answer. Every other answer is dropped.
 */
function carryOver(prev: Answers, next: Pick<Answers, "goals" | "level">): Answers {
  const before = askedBranches(prev);
  const branch: Partial<Record<GoalKey, number>> = {};
  for (const [goal, key] of askedBranches(next)) {
    const a = prev.branch?.[goal];
    if (a !== undefined && before.get(goal) === key) branch[goal] = a;
  }
  return { ...next, branch };
}
