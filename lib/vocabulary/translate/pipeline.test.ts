import { describe, expect, it, vi } from "vitest";
import type { StructuredCaller } from "../../claude/structuredCall";
import type { UsageEvent } from "../../costs/usageEvent";
import { AnalysisStepError } from "../../voice/analysis/errors";
import { runTranslationSweep, translateWord, TRANSLATION_TUNING, type TranslationDeps, type TranslationStore } from "./pipeline";

/**
 * A store with migration 138's rules in memory: claim refuses a word that has a translation or
 * one in flight, and counts a cap; fill writes only while the word has none, and a call that
 * never answered gives its claim back. The SQL itself is proved by supabase/verify/138.
 */
type Word = { phrase: string; context: string | null; translation: string | null; source: string | null; attempts: number };

function fakeStore(words: Record<string, Word>, options: { capAfter?: number } = {}) {
  const claims = new Map<number, string>();
  let next = 1;
  const store: TranslationStore & { claims: Map<number, string> } = {
    claims,
    async claim(id) {
      const w = words[id];
      if (!w) return { ok: false, error: "not_found" };
      if (w.translation !== null) return { ok: false, error: "not_needed" };
      if ([...claims.values()].includes(id)) return { ok: false, error: "in_flight" };
      if (options.capAfter !== undefined && claims.size >= options.capAfter) {
        return { ok: false, error: "daily_cap", retryAt: "2026-12-20T10:00:00Z" };
      }
      const claimId = next++;
      claims.set(claimId, id);
      return { ok: true, claimId, phrase: w.phrase, phraseKey: w.phrase.toLowerCase(), context: w.context };
    },
    async fill(id, claimId, _key, translation, model) {
      const w = words[id];
      if (model === null) {
        const released = claims.delete(claimId);
        w.attempts = Math.min(w.attempts + 1, 3);
        return { filled: false, cached: false, released };
      }
      claims.delete(claimId); // the test's own bookkeeping: the call is over
      if (translation === null) {
        w.attempts = 3;
        return { filled: false, cached: false, released: false };
      }
      if (w.translation !== null) return { filled: false, cached: false, released: false };
      w.translation = translation;
      w.source = "ai";
      return { filled: true, cached: w.context !== null, released: false };
    },
    async pending(limit) {
      return Object.entries(words)
        .filter(([, w]) => w.translation === null && w.attempts < 3)
        .slice(0, limit)
        .map(([id]) => id);
    },
    async purgeClaims() {
      return 0;
    },
  };
  return store;
}

const word = (phrase: string, context: string | null = null, translation: string | null = null): Word => ({
  phrase,
  context,
  translation,
  source: translation ? "author" : null,
  attempts: 0,
});

const usage = { inputTokens: 46, outputTokens: 14, cacheWriteTokens: 0, cacheReadTokens: 696 };

function caller(answer: string | null | Error) {
  const fn = vi.fn(async () => {
    if (answer instanceof Error) throw answer;
    return {
      parsed: { translation: answer },
      model: "claude-haiku-5-5",
      usage: { ...usage, effort: "low" as const, stopReason: "end_turn", fallbackRan: false },
    };
  });
  return fn as unknown as StructuredCaller & typeof fn;
}

function deps(store: TranslationStore, call: StructuredCaller, mode: "on" | "off" = "on") {
  const events: UsageEvent[] = [];
  const d: TranslationDeps = {
    mode,
    store,
    call,
    model: "claude-haiku-5-5",
    instruction: async () => "INSTRUCTION",
    recordUsage: async (e) => {
      events.push(e);
    },
  };
  return { d, events };
}

describe("translateWord", () => {
  it("a miss: one call with the phrase and its sentence, the word filled from the answer, the call in the ledger", async () => {
    const words = { w: word("run", "I run every day.") };
    const call = caller("бегать");
    const { d, events } = deps(fakeStore(words), call);
    expect(await translateWord("w", d)).toEqual({ kind: "done", translation: "бегать", filled: true });
    expect(words.w).toMatchObject({ translation: "бегать", source: "ai" });
    expect(call).toHaveBeenCalledWith({
      model: "claude-haiku-5-5",
      schema: expect.anything(),
      system: "INSTRUCTION",
      user: "<phrase>run</phrase>\n<sentence>I run every day.</sentence>",
      tuning: TRANSLATION_TUNING,
    });
    expect(events).toEqual([
      { provider: "anthropic", feature: "vocab_translation", model: "claude-haiku-5-5", step: "translate", tokens: usage, audioSeconds: null, outcome: "ok" },
    ]);
  });

  it("the request carries no user, course or lesson: only the phrase and the sentence", async () => {
    const call = caller("растопить лёд");
    const { d } = deps(fakeStore({ w: word("break the ice") }), call);
    await translateWord("w", d);
    const sent = call.mock.calls[0] as unknown as [{ user: string; system: string }];
    expect(sent[0].user).toBe("<phrase>break the ice</phrase>");
    expect(Object.keys(sent[0]).sort()).toEqual(["model", "schema", "system", "tuning", "user"]);
  });

  it("a list hit or a cache hit: the word already has its translation, so nothing is called", async () => {
    const words = { list: word("run", "I run every day.", "бежать"), cache: word("walk", "I walk to work.", "хожу") };
    const call = caller("x");
    const { d, events } = deps(fakeStore(words), call);
    expect(await translateWord("list", d)).toEqual({ kind: "skipped", reason: "not_needed" });
    expect(await translateWord("cache", d)).toEqual({ kind: "skipped", reason: "not_needed" });
    expect(call).not.toHaveBeenCalled();
    expect(events).toEqual([]);
    expect(words.list.translation).toBe("бежать");
  });

  it("mode off: no claim, no call, the word stays pending", async () => {
    const words = { w: word("run") };
    const store = fakeStore(words);
    const claim = vi.spyOn(store, "claim");
    const call = caller("бегать");
    const { d } = deps(store, call, "off");
    expect(await translateWord("w", d)).toEqual({ kind: "off" });
    expect(claim).not.toHaveBeenCalled();
    expect(call).not.toHaveBeenCalled();
    expect(words.w.translation).toBeNull();
  });

  it("the cap: no call, the word stays pending, and the caller learns when to come back", async () => {
    const words = { w: word("run") };
    const call = caller("бегать");
    const { d } = deps(fakeStore(words, { capAfter: 0 }), call);
    expect(await translateWord("w", d)).toEqual({ kind: "capped", retryAt: "2026-12-20T10:00:00Z" });
    expect(call).not.toHaveBeenCalled();
    expect(words.w.translation).toBeNull();
  });

  it("a failed call: the claim is given back, the word stays pending with one attempt counted", async () => {
    const words = { w: word("run") };
    const store = fakeStore(words);
    const { d, events } = deps(store, caller(new AnalysisStepError("x", "llm_http_503", true)));
    expect(await translateWord("w", d)).toEqual({ kind: "failed", code: "llm_http_503" });
    expect(store.claims.size).toBe(0);
    expect(words.w).toMatchObject({ translation: null, attempts: 1 });
    expect(events).toEqual([]);
  });

  it("a refusal the model ran is recorded as a failed call, and still never blocks the word", async () => {
    const words = { w: word("bitch") };
    const spent = { model: "claude-haiku-5-5", tokens: usage };
    const { d, events } = deps(fakeStore(words), caller(new AnalysisStepError("x", "llm_refusal", false, spent)));
    expect(await translateWord("w", d)).toEqual({ kind: "failed", code: "llm_refusal" });
    expect(events).toEqual([expect.objectContaining({ feature: "vocab_translation", outcome: "failed", tokens: usage })]);
    expect(words.w.translation).toBeNull();
  });

  it("a failure that is not an AnalysisStepError still gives the claim back", async () => {
    const words = { w: word("run") };
    const store = fakeStore(words);
    const { d } = deps(store, caller(new Error("boom")));
    expect(await translateWord("w", d)).toEqual({ kind: "failed", code: "unknown" });
    expect(store.claims.size).toBe(0);
  });

  it("the model has no translation: nothing stored, not retried", async () => {
    const words = { w: word("qwrtx") };
    const { d } = deps(fakeStore(words), caller(null));
    expect(await translateWord("w", d)).toEqual({ kind: "no_answer" });
    expect(words.w).toMatchObject({ translation: null, attempts: 3 });
  });

  it("Cyrillic is never sent: the claim is given back and no call is made", async () => {
    const words = { w: word("скучать") };
    const store = fakeStore(words);
    const call = caller("x");
    const { d } = deps(store, call);
    expect(await translateWord("w", d)).toEqual({ kind: "not_sent", reason: "cyrillic" });
    expect(call).not.toHaveBeenCalled();
    expect(store.claims.size).toBe(0);
  });

  it("a learner who typed their own while the call ran keeps it", async () => {
    const words = { w: word("run") };
    const call = vi.fn(async () => {
      words.w.translation = "бегаю";
      words.w.source = "learner";
      return { parsed: { translation: "бегать" }, model: "claude-haiku-5-5", usage: { ...usage, effort: "low", stopReason: "end_turn", fallbackRan: false } };
    }) as unknown as StructuredCaller;
    const { d } = deps(fakeStore(words), call);
    expect(await translateWord("w", d)).toEqual({ kind: "done", translation: "бегать", filled: false });
    expect(words.w).toMatchObject({ translation: "бегаю", source: "learner" });
  });
});

describe("runTranslationSweep", () => {
  const clock = () => 0;

  it("fills every pending word once; a second run finds nothing to do", async () => {
    const words = { a: word("run"), b: word("break the ice"), c: word("fair", null, "честный") };
    const call = caller("перевод");
    const { d } = deps(fakeStore(words), call);
    const first = await runTranslationSweep(d, { budgetMs: 1000, now: clock });
    expect(first).toMatchObject({ listed: 2, outcomes: { done: 2 }, stoppedEarly: false });
    const second = await runTranslationSweep(d, { budgetMs: 1000, now: clock });
    expect(second).toMatchObject({ listed: 0, outcomes: { done: 0 } });
    expect(call).toHaveBeenCalledTimes(2);
  });

  it("a learner's own translation survives a later sweep", async () => {
    const words = { w: word("run") };
    const call = caller("бегать");
    const { d } = deps(fakeStore(words, { capAfter: 0 }), call);
    await runTranslationSweep(d, { budgetMs: 1000, now: clock }); // capped: still pending
    words.w.translation = "бегаю";
    words.w.source = "learner";
    const later = await runTranslationSweep({ ...d, store: fakeStore(words) }, { budgetMs: 1000, now: clock });
    expect(later.listed).toBe(0);
    expect(call).not.toHaveBeenCalled();
    expect(words.w).toMatchObject({ translation: "бегаю", source: "learner" });
  });

  it("a failed word is retried by the next sweep, and dropped after three failures", async () => {
    const words = { w: word("run") };
    const call = caller(new AnalysisStepError("x", "llm_network", true));
    const { d } = deps(fakeStore(words), call);
    for (let i = 0; i < 4; i++) await runTranslationSweep(d, { budgetMs: 1000, now: clock });
    expect(call).toHaveBeenCalledTimes(3);
    expect(words.w.attempts).toBe(3);
  });

  it("mode off: claims are still purged, nothing is listed or called", async () => {
    const store = fakeStore({ w: word("run") });
    const purge = vi.spyOn(store, "purgeClaims").mockResolvedValue(4);
    const pending = vi.spyOn(store, "pending");
    const { d } = deps(store, caller("x"), "off");
    expect(await runTranslationSweep(d, { budgetMs: 1000, now: clock })).toMatchObject({ mode: "off", purgedClaims: 4, listed: 0 });
    expect(purge).toHaveBeenCalledOnce();
    expect(pending).not.toHaveBeenCalled();
  });

  it("stops when its time budget runs out and says so", async () => {
    const words = { a: word("run"), b: word("walk"), c: word("jump") };
    let t = 0;
    const { d } = deps(fakeStore(words), caller("x"));
    const out = await runTranslationSweep(d, { budgetMs: 15, now: () => (t += 10) });
    expect(out.stoppedEarly).toBe(true);
    expect(out.outcomes.done).toBeLessThan(3);
  });

  it("asks the store for at most its limit", async () => {
    const store = fakeStore({ w: word("run") });
    const pending = vi.spyOn(store, "pending");
    const { d } = deps(store, caller("x"));
    await runTranslationSweep(d, { budgetMs: 1000, now: clock });
    await runTranslationSweep(d, { limit: 5, budgetMs: 1000, now: clock });
    expect(pending.mock.calls).toEqual([[200], [5]]);
  });
});
