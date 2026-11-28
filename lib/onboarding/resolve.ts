/**
 * Complete answers → the result (docs/onboarding-quiz.md, "Flow" step 4,
 * "Special cases" and "The result"). Pure: what is live is decided later
 * (playable.ts).
 */
import { branchesAsked, levelOf, nextStep, type Answers } from "./flow";
import {
  BRANCHES,
  CELLS,
  PACKAGES,
  cellPackage,
  inListOrder,
  type BranchKey,
  type GoalKey,
  type Level,
  type PackageKey,
} from "./routes";

export type Quote =
  | { readonly kind: "answer"; readonly goal: GoalKey; readonly branch: BranchKey; readonly index: number }
  | { readonly kind: "goal"; readonly goal: GoalKey };

export interface Route {
  readonly package: Exclude<PackageKey, "songs">;
  readonly goal: GoalKey;
  readonly start: string;
  /** The start course first, then the package's other courses in package order. */
  readonly order: readonly string[];
  readonly quote: Quote;
}

export interface SongsShowcase {
  readonly goal: "fun";
  /** p4's also-fits line; null when p4 is already one of the routes. */
  readonly alsoFits: PackageKey | null;
}

export interface QuizResult {
  readonly level: Level;
  readonly routes: readonly Route[];
  readonly songs: SongsShowcase | null;
  /** work + A2's next-step package, whenever work is among the goals at A2. */
  readonly nextStep: PackageKey | null;
  /** fun among the goals at A2; shown only while no A2 song course is live (playable.ts). */
  readonly songsNoteCandidate: boolean;
}

export function displayOrder(pkg: PackageKey, start: string): string[] {
  const slugs = PACKAGES[pkg].courses.map((c) => c.slug);
  return [start, ...slugs.filter((s) => s !== start)];
}

/** Null unless the answers are complete. */
export function resolveQuiz(answers: Answers): QuizResult | null {
  if (nextStep(answers).step.kind !== "done") return null;
  const level = levelOf(answers.level as number) as Level;
  const goals = inListOrder(answers.goals ?? []);
  const asked = new Set(branchesAsked(goals, level).map((a) => a.goal));

  const routes: Route[] = [];
  let songs: SongsShowcase | null = null;
  const seen = new Set<PackageKey>();
  let alsoFits: PackageKey | null = null;
  let nextStepPkg: PackageKey | null = null;
  let songsNoteCandidate = false;

  for (const goal of goals) {
    const cell = CELLS[goal][level];
    // Per-goal lines hold even when another goal brought the package.
    if (cell.kind === "package") {
      if (cell.nextStep) nextStepPkg = cell.nextStep;
      if (cell.songsNote) songsNoteCandidate = true;
    }
    const pkg = cellPackage(cell);
    if (seen.has(pkg)) continue;
    seen.add(pkg);
    if (cell.kind === "songs") {
      songs = { goal: "fun", alsoFits: null };
      alsoFits = cell.alsoFits;
      continue;
    }
    let start: string;
    let quote: Quote;
    if (cell.branch && asked.has(goal)) {
      const index = answers.branch?.[goal] as number;
      start = (BRANCHES[cell.branch].starts[level] as readonly string[])[index];
      quote = { kind: "answer", goal, branch: cell.branch, index };
    } else {
      start = cell.start as string;
      quote = { kind: "goal", goal };
    }
    routes.push({ package: cell.package, goal, start, order: displayOrder(cell.package, start), quote });
  }

  if (songs && alsoFits && !seen.has(alsoFits)) songs = { ...songs, alsoFits };
  return { level, routes, songs, nextStep: nextStepPkg, songsNoteCandidate };
}
