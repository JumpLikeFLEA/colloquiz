import type { ViewAnalysis } from "./view";

/**
 * Which fixed headline a finished analysis opens with (VOICE-023, docs/decisions/0302). The model
 * writes no headline: it is chosen from stored fields, and the stored `summary` sits under it.
 * An off-task take never reaches this: it keeps its own card with no praise (0262 Decision 1).
 */
export type HeadlineKey =
  | "goodStart"
  | "niceWork"
  | "finishTask"
  | "bigStep"
  | "gettingThere"
  | "progress"
  | "finalRecording";

export function headlineKey(a: Pick<ViewAnalysis, "kind" | "taskFit" | "goal" | "goalReached">): HeadlineKey {
  if (a.taskFit === "partly") return "finishTask";
  if (a.kind === "final") return "finalRecording";
  if (a.kind === "interim") {
    if (a.goalReached?.status === "reached") return "bigStep";
    return a.goalReached?.status === "partly" ? "gettingThere" : "progress";
  }
  // Only a `before` task carries a goal (0156 Decision 10): its take is the start of something.
  return a.goal ? "goodStart" : "niceWork";
}
