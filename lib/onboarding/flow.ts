/**
 * The quiz flow (docs/onboarding-quiz.md, "Flow"): which question comes next
 * for a partial set of answers, and how many questions the progress line counts.
 */
import {
  CELLS,
  LEVEL_BY_ANSWER,
  cellPackage,
  inListOrder,
  type BranchKey,
  type GoalKey,
  type Level,
  type PackageKey,
} from "./routes";

/** Answer indices are 0-based. `branch` is keyed by the goal that asks it. */
export interface Answers {
  readonly goals?: readonly GoalKey[];
  /** Q2 answer index (0..3). */
  readonly level?: number;
  readonly branch?: Readonly<Partial<Record<GoalKey, number>>>;
}

export type Step =
  | { readonly kind: "goals" }
  | { readonly kind: "level" }
  | { readonly kind: "branch"; readonly goal: GoalKey; readonly branch: BranchKey }
  | { readonly kind: "done" };

export interface FlowPosition {
  readonly step: Step;
  /** 1-based number of the step being asked; equals `total` when done. */
  readonly number: number;
  /** Questions the progress line counts: 3 until the level is known. */
  readonly total: number;
}

export interface AskedBranch {
  readonly goal: GoalKey;
  readonly branch: BranchKey;
}

export function levelOf(levelAnswer: number): Level | undefined {
  return LEVEL_BY_ANSWER[levelAnswer];
}

/**
 * Walks the goals in list order: a goal whose package is already in the result
 * asks nothing; otherwise it asks its cell's branch, if it has one.
 */
export function branchesAsked(goals: readonly GoalKey[], level: Level): AskedBranch[] {
  const seen = new Set<PackageKey>();
  const asked: AskedBranch[] = [];
  for (const goal of inListOrder(goals)) {
    const cell = CELLS[goal][level];
    const pkg = cellPackage(cell);
    if (seen.has(pkg)) continue;
    seen.add(pkg);
    if (cell.kind === "package" && cell.branch) asked.push({ goal, branch: cell.branch });
  }
  return asked;
}

export function nextStep(answers: Answers): FlowPosition {
  const goals = answers.goals ?? [];
  if (goals.length === 0) return { step: { kind: "goals" }, number: 1, total: 3 };
  const level = answers.level === undefined ? undefined : levelOf(answers.level);
  if (level === undefined) return { step: { kind: "level" }, number: 2, total: 3 };
  const asked = branchesAsked(goals, level);
  const total = 2 + asked.length;
  for (let i = 0; i < asked.length; i++) {
    if (answers.branch?.[asked[i].goal] === undefined) {
      return { step: { kind: "branch", ...asked[i] }, number: 3 + i, total };
    }
  }
  return { step: { kind: "done" }, number: total, total };
}
