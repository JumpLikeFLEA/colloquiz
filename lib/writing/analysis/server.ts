import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { createUsageRecorder } from "@/lib/costs/ledgerServer";
import { createStructuredCaller } from "@/lib/claude/structuredCall";
import { analysisLevel } from "@/lib/voice/analysis/level";
import { lessonContext } from "@/lib/voice/analysis/lessonContext";
import { instructionBody } from "@/lib/voice/analysis/request";
import { parseWritingAnalysisMode, writingAnalysisModel } from "./mode";
import { runWritingCheck, type CheckClaim, type CheckDeps, type CheckOutcome, type CheckStore } from "./pipeline";
import { lessonExpressions, writingTaskPrompt } from "./request";
import { CHECK_INSTRUCTION_VERSION } from "./schema";

/**
 * The real dependencies of pipeline.ts (WRITE-008, docs/decisions/0313): the service-role client
 * for writing_check_claim / finish / fail (migration 129) and the reads, Claude through the shared
 * structured call, and the usage ledger. Server only: it holds the service role and the key.
 */

const INSTRUCTION_FILE = join(process.cwd(), "prompts", "writing-analysis", `check-${CHECK_INSTRUCTION_VERSION}.md`);
let instructionCache: string | null = null;

/** Read from the repo's prompts/ folder, which next.config's outputFileTracingIncludes ships with the routes. */
async function readInstruction(): Promise<string> {
  instructionCache ??= instructionBody(await readFile(INSTRUCTION_FILE, "utf8"));
  return instructionCache;
}

function rpcFailed(name: string, error: { message: string }): never {
  throw new Error(`${name}: ${error.message}`);
}

export function createCheckStore(admin: SupabaseClient): CheckStore {
  return {
    async claim(checkId, leaseSeconds): Promise<CheckClaim> {
      const { data, error } = await admin.rpc("writing_check_claim", { p_check_id: checkId, p_lease_seconds: leaseSeconds });
      if (error) rpcFailed("writing_check_claim", error);
      const r = data as Record<string, unknown>;
      if (r.claimed !== true) return { claimed: false, status: String(r.status ?? "missing") };
      return {
        claimed: true,
        courseId: String(r.course_id),
        lessonId: String(r.lesson_id),
        blockId: String(r.block_id),
        lessonVersionId: String(r.lesson_version_id),
        body: String(r.body),
      };
    },

    async load(claim) {
      const { data: version, error: vErr } = await admin
        .from("lesson_versions")
        .select("document")
        .eq("id", claim.lessonVersionId)
        .maybeSingle();
      if (vErr) rpcFailed("lesson_versions read", vErr);
      const document = version?.document;

      // As voice (0261 Decision 7, 0262 Decision 2): a failed read costs the level or the lesson block,
      // not the check.
      const { data: course, error: cErr } = await admin.from("courses").select("level").eq("id", claim.courseId).maybeSingle();
      if (cErr) console.error("writing check: course level read:", cErr.message);
      const { data: lessonRow, error: lErr } = await admin
        .from("lessons")
        .select("title, description")
        .eq("id", claim.lessonId)
        .maybeSingle();
      if (lErr) console.error("writing check: lesson read:", lErr.message);

      return {
        level: analysisLevel(course?.level),
        lesson: lessonContext(lessonRow?.title, lessonRow?.description, document),
        taskPrompt: writingTaskPrompt(document, claim.blockId),
        expressions: lessonExpressions(document),
      };
    },

    async finish(checkId, result, promptVersion, model, usage) {
      const { data, error } = await admin.rpc("writing_check_finish", {
        p_check_id: checkId,
        p_result: result,
        p_prompt_version: promptVersion,
        p_model: model,
        p_usage: usage,
      });
      if (error) rpcFailed("writing_check_finish", error);
      return data === true;
    },

    async fail(checkId, code) {
      const { data, error } = await admin.rpc("writing_check_fail", { p_check_id: checkId, p_failure: code });
      if (error) rpcFailed("writing_check_fail", error);
      return data === true;
    },
  };
}

/** Builds the real pipeline. In `on`, a missing key is a loud configuration error. */
export function createCheckDeps(env: Record<string, string | undefined> = process.env): CheckDeps {
  const mode = parseWritingAnalysisMode(env.WRITING_ANALYSIS_MODE);
  const apiKey = env.ANTHROPIC_API_KEY?.trim();
  if (mode === "on" && !apiKey) throw new Error("WRITING_ANALYSIS_MODE is on but ANTHROPIC_API_KEY is not set");
  const admin = createAdminClient();
  return {
    mode,
    store: createCheckStore(admin),
    call: createStructuredCaller({ apiKey }),
    model: writingAnalysisModel(env),
    instruction: readInstruction,
    recordUsage: createUsageRecorder(admin),
  };
}

/** What the routes call from `after()`: never throws, and logs what went wrong. The row is the record. */
export async function runCheckInBackground(checkId: string): Promise<CheckOutcome | null> {
  try {
    const outcome = await runWritingCheck(checkId, createCheckDeps());
    if (outcome.kind === "failed" || outcome.kind === "retry") {
      console.error(`writing check ${checkId}: ${outcome.kind} ${outcome.code}`);
    }
    return outcome;
  } catch (e) {
    console.error(`writing check ${checkId}:`, e);
    return null;
  }
}
