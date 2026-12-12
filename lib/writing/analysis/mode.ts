/**
 * The AI check's switch, WRITING_ANALYSIS_MODE (docs/decisions/0313 Decision 7). Anything but `on`
 * is `off`, so a missing or misspelt value fails closed: production stays off until privacy policy
 * 1.17 is published and migration 129 is on hosted. The button on the card and the hidden model
 * answer both follow it.
 */
export type WritingAnalysisMode = "off" | "on";

export function parseWritingAnalysisMode(raw: string | null | undefined): WritingAnalysisMode {
  return raw?.trim().toLowerCase() === "on" ? "on" : "off";
}

export const DEFAULT_WRITING_ANALYSIS_MODEL = "claude-sonnet-5-5";

/** The voice analysis's model by default (0313 Decision 9); a retired id is a changed variable, not a deploy. */
export function writingAnalysisModel(env: Record<string, string | undefined> = process.env): string {
  return env.WRITING_ANALYSIS_MODEL?.trim() || DEFAULT_WRITING_ANALYSIS_MODEL;
}
