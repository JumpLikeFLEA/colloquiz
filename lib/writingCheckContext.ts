import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { failSoft } from "@/lib/failSoft";
import { createClient } from "@/lib/supabase/server";
import { withHeadline } from "@/lib/writing/analysis/headlineText";
import { parseWritingAnalysisMode } from "@/lib/writing/analysis/mode";
import { CHECK_VIEW_COLUMNS, checkForBlock, type WritingCheckContext, type WritingCheckView } from "@/lib/writing/analysis/view";

/**
 * WRITE-010 (docs/decisions/0313) — the lesson page's read for the AI check on writing tasks.
 * Undefined while WRITING_ANALYSIS_MODE is off or the lesson has no writing task: the card is as
 * before and the player keeps the example. A visitor gets the context with no lesson id (the
 * sign-in line) and no read. A signed-in learner's checks for the lesson are read under their own
 * session (migration 129's owner policy), failing soft to none: a failed read costs the stored
 * result on this load, never the lesson.
 */
export function hasWritingTask(document: readonly unknown[]): boolean {
  return document.some(
    (b) => typeof b === "object" && b !== null && (b as { kind?: unknown }).kind === "task" && (b as { type?: unknown }).type === "writing",
  );
}

export async function getWritingCheckContext(
  lessonId: string,
  document: readonly unknown[],
  signedIn: boolean,
  lessonPath: string,
  /** The page's saved choice: a B1/B2 result's headline follows it (docs/decisions/0364). */
  lang: SurfaceLang = "en",
): Promise<WritingCheckContext | undefined> {
  if (parseWritingAnalysisMode(process.env.WRITING_ANALYSIS_MODE) !== "on" || !hasWritingTask(document)) return undefined;
  if (!signedIn) return { lessonId: null, signInNext: lessonPath, checks: {} };

  const rows = await failSoft(
    "failed to read the lesson's writing checks",
    async () => {
      const supabase = await createClient();
      const { data, error } = await supabase.from("writing_checks").select(CHECK_VIEW_COLUMNS).eq("lesson_id", lessonId);
      if (error) throw new Error(error.message);
      return (data ?? []) as unknown[];
    },
    [] as unknown[],
  );
  const checks: Record<string, WritingCheckView> = {};
  const blockIds = new Set(rows.map((r) => (r as { block_id?: unknown }).block_id).filter((x): x is string => typeof x === "string"));
  for (const id of blockIds) {
    const view = checkForBlock(rows, id);
    if (view) checks[id] = withHeadline(view, lang);
  }
  return { lessonId, signInNext: lessonPath, checks };
}
