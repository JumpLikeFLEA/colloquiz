import { describe, expect, it } from "vitest";
import type { StructuredCaller } from "../../claude/structuredCall";
import type { UsageEvent } from "../../costs/usageEvent";
import { AnalysisStepError } from "../../voice/analysis/errors";
import { runWritingCheck, type CheckClaim, type CheckDeps, type CheckJob } from "./pipeline";
import type { RawWritingCheck, StoredWritingCheck } from "./schema";

const claim: CheckClaim = {
  claimed: true,
  courseId: "6f1c0d2e-c0u-1",
  lessonId: "6f1c0d2e-l0n-2",
  blockId: "w1",
  lessonVersionId: "6f1c0d2e-v0n-3",
  body: "I work as a engineer.",
};
const job: CheckJob = { level: "A2", lesson: { title: "Jobs", about: null, sections: [] }, taskPrompt: "Write about your job.", expressions: ["I work as"] };
const output: RawWritingCheck = {
  task_fit: "on_task",
  summary: "Clear.",
  strengths: [],
  errors: [{ quote: "a engineer", correction: "an engineer", category: "grammar", explanation: "An." }],
  main_error: 0,
  upgrades: [],
  expressions_used: [{ expression: "I work as", quote: "I work as" }],
  improved: "I work as an engineer.",
  goal: "Use an.",
};
const usage = { inputTokens: 10, outputTokens: 20, cacheWriteTokens: 0, cacheReadTokens: 5, effort: "high" as const, stopReason: "end_turn", fallbackRan: false };

function harness(over: { claim?: CheckClaim; job?: CheckJob; call?: StructuredCaller; finish?: boolean; mode?: "on" | "off" } = {}) {
  const log: string[] = [];
  const events: UsageEvent[] = [];
  const calls: { model: string; system: string; user: string }[] = [];
  let finished: { result: StoredWritingCheck; promptVersion: string; model: string } | null = null;
  let failed: string | null = null;
  const deps: CheckDeps = {
    mode: over.mode ?? "on",
    model: "claude-sonnet-5-5",
    instruction: async () => "SYSTEM",
    recordUsage: async (e) => {
      events.push(e);
    },
    call:
      over.call ??
      ((async (input) => {
        calls.push({ model: input.model, system: input.system, user: input.user });
        return { parsed: output, model: "claude-sonnet-5-5", usage };
      }) as StructuredCaller),
    store: {
      claim: async (_id, lease) => {
        log.push(`claim ${lease}`);
        return over.claim ?? claim;
      },
      load: async () => {
        log.push("load");
        return over.job ?? job;
      },
      finish: async (_id, result, promptVersion, model) => {
        log.push("finish");
        finished = { result, promptVersion, model };
        return over.finish ?? true;
      },
      fail: async (_id, code) => {
        log.push(`fail ${code}`);
        failed = code;
        return true;
      },
    },
  };
  return { deps, log, events, calls, get finished() { return finished; }, get failed() { return failed; } };
}

const throwing = (err: unknown): StructuredCaller => (async () => { throw err; }) as StructuredCaller;

describe("runWritingCheck (WRITE-008)", () => {
  it("off: touches nothing", async () => {
    const h = harness({ mode: "off" });
    expect(await runWritingCheck("c1", h.deps)).toEqual({ kind: "off" });
    expect(h.log).toEqual([]);
  });

  it("claims, loads, calls once, records usage, validates and finishes with check-v3", async () => {
    const h = harness();
    expect(await runWritingCheck("c1", h.deps)).toEqual({ kind: "done" });
    expect(h.log).toEqual(["claim 150", "load", "finish"]);
    expect(h.calls).toHaveLength(1);
    expect(h.calls[0].system).toBe("SYSTEM");
    expect(h.calls[0].user).toContain("<answer>I work as a engineer.</answer>");
    expect(h.calls[0].user).toContain("<course_level>A2</course_level>");
    expect(h.events).toEqual([
      { provider: "anthropic", feature: "writing_analysis", model: "claude-sonnet-5-5", step: "check", tokens: { inputTokens: 10, outputTokens: 20, cacheWriteTokens: 0, cacheReadTokens: 5 }, audioSeconds: null, characters: null, outcome: "ok" },
    ]);
    expect(h.finished!.promptVersion).toBe("check-v3");
    expect(h.finished!.result.errors[0]).toMatchObject({ quote: "a engineer", span: { start: 10, end: 20 } });
    expect(h.finished!.result.level).toBe("A2");
  });

  it("sends no ids: the claim's course, lesson and version ids never reach the message", async () => {
    const h = harness();
    await runWritingCheck("c1-id", h.deps);
    for (const id of ["c1-id", "6f1c0d2e"]) expect(h.calls[0].user).not.toContain(id);
  });

  it("not claimed: stops without calling", async () => {
    const h = harness({ claim: { claimed: false, status: "done" } });
    expect(await runWritingCheck("c1", h.deps)).toEqual({ kind: "not_claimed", status: "done" });
    expect(h.log).toEqual(["claim 150"]);
  });

  it("a task no longer in the version fails the check without a paid call", async () => {
    const h = harness({ job: { ...job, taskPrompt: null } });
    expect(await runWritingCheck("c1", h.deps)).toEqual({ kind: "failed", code: "task_gone" });
    expect(h.calls).toHaveLength(0);
    expect(h.events).toEqual([]);
  });

  it("a refusal fails the row and records the paid call as failed", async () => {
    const spent = { model: "claude-sonnet-5-5", tokens: { inputTokens: 1, outputTokens: 2, cacheWriteTokens: 0, cacheReadTokens: 0 } };
    const h = harness({ call: throwing(new AnalysisStepError("no", "llm_refusal", false, spent)) });
    expect(await runWritingCheck("c1", h.deps)).toEqual({ kind: "failed", code: "llm_refusal" });
    expect(h.failed).toBe("llm_refusal");
    expect(h.events.map((e) => `${e.feature}:${e.outcome}`)).toEqual(["writing_analysis:failed"]);
  });

  it("a transient failure leaves the row for the next poll and records nothing unpaid", async () => {
    const h = harness({ call: throwing(new AnalysisStepError("503", "llm_http_503", true)) });
    expect(await runWritingCheck("c1", h.deps)).toEqual({ kind: "retry", code: "llm_http_503" });
    expect(h.failed).toBeNull();
    expect(h.events).toEqual([]);
  });

  it("an unexpected error is a retry, never a failure", async () => {
    const h = harness({ call: throwing(new Error("boom")) });
    expect(await runWritingCheck("c1", h.deps)).toEqual({ kind: "retry", code: "unknown" });
    expect(h.failed).toBeNull();
  });

  it("a late finish is discarded, the call still recorded", async () => {
    const h = harness({ finish: false });
    expect(await runWritingCheck("c1", h.deps)).toEqual({ kind: "discarded" });
    expect(h.events).toHaveLength(1);
  });
});
