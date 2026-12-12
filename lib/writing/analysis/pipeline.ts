import type { StructuredCaller, StructuredUsage } from "../../claude/structuredCall";
import { claudeEvent, recordSafely, tokensOf, type RecordUsage } from "../../costs/usageEvent";
import { AnalysisStepError } from "../../voice/analysis/errors";
import type { AnalysisLevel } from "../../voice/analysis/level";
import type { LessonContext } from "../../voice/analysis/schema";
import type { WritingAnalysisMode } from "./mode";
import { buildWritingUserMessage } from "./request";
import { checkPromptVersion, WritingCheckOutputSchema, type StoredWritingCheck } from "./schema";
import { validateWritingCheck } from "./validate";
import { promptSafeText } from "../../voice/analysis/request";

/**
 * One AI check, start to end (WRITE-008, docs/decisions/0313). Pure over injected dependencies, so
 * the order and every failure path are tested with fakes; server.ts wires the real ones. Voice's
 * shape (lib/voice/analysis/pipeline.ts) without the transcription: claim a lease, load what the
 * prompt needs, one Claude call, validate, finish.
 *
 * - Never throws for a provider failure. A transient one (a timeout, a 429, a 5xx) leaves the row
 *   in progress and the lease to expire, so the card's next status poll restarts it; any other is
 *   final and fails the row, which frees the learner's slot for a retry (migration 129).
 * - Every paid call is recorded in the usage ledger, failures included (0207).
 * - `off` touches nothing: the row stays pending and a poll restarts it once the switch is on.
 */

export const LEASE_SECONDS = 150;

export type CheckClaim =
  | {
      claimed: true;
      courseId: string;
      lessonId: string;
      blockId: string;
      lessonVersionId: string;
      body: string;
    }
  | { claimed: false; status: string };

export type CheckJob = {
  level: AnalysisLevel | null;
  lesson: LessonContext | null;
  /** Null when the version no longer has the block as a writing task. */
  taskPrompt: string | null;
  expressions: string[];
};

export type CheckStore = {
  claim(checkId: string, leaseSeconds: number): Promise<CheckClaim>;
  load(claim: Extract<CheckClaim, { claimed: true }>): Promise<CheckJob>;
  finish(checkId: string, result: StoredWritingCheck, promptVersion: string, model: string, usage: StructuredUsage): Promise<boolean>;
  fail(checkId: string, code: string): Promise<boolean>;
};

export type CheckDeps = {
  mode: WritingAnalysisMode;
  store: CheckStore;
  call: StructuredCaller;
  model: string;
  instruction(): Promise<string>;
  recordUsage: RecordUsage;
};

export type CheckOutcome =
  | { kind: "off" }
  | { kind: "not_claimed"; status: string }
  | { kind: "done" }
  | { kind: "discarded" }
  | { kind: "failed"; code: string }
  | { kind: "retry"; code: string };

const STEP = "check";

export async function runWritingCheck(checkId: string, deps: CheckDeps): Promise<CheckOutcome> {
  if (deps.mode !== "on") return { kind: "off" };

  const claim = await deps.store.claim(checkId, LEASE_SECONDS);
  if (!claim.claimed) return { kind: "not_claimed", status: claim.status };

  const job = await deps.store.load(claim);
  if (job.taskPrompt === null) {
    await deps.store.fail(checkId, "task_gone");
    return { kind: "failed", code: "task_gone" };
  }

  const answer = promptSafeText(claim.body);
  const system = await deps.instruction();
  const user = buildWritingUserMessage({
    level: job.level,
    lesson: job.lesson,
    taskPrompt: job.taskPrompt,
    expressions: job.expressions,
    answer: claim.body,
  });

  let res;
  try {
    res = await deps.call({ model: deps.model, schema: WritingCheckOutputSchema, system, user });
  } catch (e) {
    if (!(e instanceof AnalysisStepError)) return { kind: "retry", code: "unknown" };
    if (e.spent) await recordSafely(deps.recordUsage, claudeEvent("writing_analysis", STEP, e.spent, "failed"));
    if (e.transient) return { kind: "retry", code: e.code };
    await deps.store.fail(checkId, e.code);
    return { kind: "failed", code: e.code };
  }
  await recordSafely(deps.recordUsage, claudeEvent("writing_analysis", STEP, { model: res.model, tokens: tokensOf(res.usage) }, "ok"));

  const result = validateWritingCheck(res.parsed, { answer, expressionsListed: job.expressions, level: job.level });
  const finished = await deps.store.finish(checkId, result, checkPromptVersion(), res.model, res.usage);
  return finished ? { kind: "done" } : { kind: "discarded" };
}
