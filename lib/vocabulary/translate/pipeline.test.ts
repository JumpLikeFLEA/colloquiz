import { describe, expect, it, vi } from "vitest";
import type { StructuredCaller } from "../../claude/structuredCall";
import type { UsageEvent } from "../../costs/usageEvent";
import { AnalysisStepError } from "../../voice/analysis/errors";
import { enrichWord, runTranslationSweep, translateWord, TRANSLATION_TUNING, type TranslationDeps, type TranslationStore } from "./pipeline";

/**
 * A store with migration 138's and 143's rules in memory: claim refuses a word that has a
 * translation or one in flight, and counts a cap shared by both kinds; fill writes only while the
 * word has none, a meaning or example only into an empty field, and a call that never answered
 * gives its claim back. The SQL itself is proved by supabase/verify/138 and 143.
 */
type Word = {
  phrase: string;
  context: string | null;
  translation: string | null;
  source: string | null;
  attempts: number;
  meaning?: string | null;
  example?: string | null;
  extraAttempts?: number;
  listMeaning?: string | null;
};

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
    async fill(id, claimId, _key, translation, model, meaning, example) {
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
      if (!w.meaning && meaning) w.meaning = meaning;
      if (!w.example && example) w.example = example;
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
    async claimExtras(id) {
      const w = words[id];
      if (!w) return { ok: false, error: "not_found" };
      if (w.translation === null || w.meaning || w.example || (w.extraAttempts ?? 0) >= 3) return { ok: false, error: "not_needed" };
      if ([...claims.values()].includes(id)) return { ok: false, error: "in_flight" };
      if (options.capAfter !== undefined && claims.size >= options.capAfter) {
        return { ok: false, error: "daily_cap", retryAt: "2026-12-20T10:00:00Z" };
      }
      const claimId = next++;
      claims.set(claimId, id);
      return {
        ok: true,
        claimId,
        phrase: w.phrase,
        phraseKey: w.phrase.toLowerCase(),
        context: w.context,
        translation: w.translation,
        translationSource: (w.source ?? "ai") as "author" | "ai" | "learner",
      };
    },
    async fillExtras(id, claimId, _key, meaning, example, model) {
      const w = words[id];
      if (model === null) {
        const released = claims.delete(claimId);
        w.extraAttempts = Math.min((w.extraAttempts ?? 0) + 1, 3);
        return { meaning: false, example: false, released };
      }
      claims.delete(claimId);
      const m = !w.meaning && meaning !== null;
      const e = !w.example && example !== null;
      if (m) w.meaning = meaning;
      if (e) w.example = example;
      w.extraAttempts = 3;
      return { meaning: m, example: e, released: false };
    },
    async pendingExtras(limit) {
      return Object.entries(words)
        .filter(([, w]) => w.translation !== null && !w.meaning && !w.example && (w.extraAttempts ?? 0) < 3)
        .slice(0, limit)
        .map(([id]) => id);
    },
    async extrasFromLists() {
      let n = 0;
      for (const w of Object.values(words)) {
        if (w.listMeaning && w.meaning !== w.listMeaning) {
          w.meaning = w.listMeaning;
          n++;
        }
      }
      return n;
    },
    async countWithoutExtras() {
      return Object.values(words).filter((w) => w.translation !== null && !w.meaning && !w.example).length;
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

type Extras = { meaning?: string | null; example?: string | null };

function caller(answer: string | null | Error, extras: Extras = {}) {
  const fn = vi.fn(async () => {
    if (answer instanceof Error) throw answer;
    return {
      parsed: { translation: answer, meaning: extras.meaning ?? null, example: extras.example ?? null },
      model: "claude-haiku-5-5",
      usage: { ...usage, effort: "low" as const, stopReason: "end_turn", fallbackRan: false },
    };
  });
  return fn as unknown as StructuredCaller & typeof fn;
}

function deps(store: TranslationStore, call: StructuredCaller, mode: "on" | "off" = "on", extrasMode: "on" | "off" = "on") {
  const events: UsageEvent[] = [];
  const d: TranslationDeps = {
    mode,
    extrasMode,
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
      { provider: "anthropic", feature: "vocab_translation", model: "claude-haiku-5-5", step: "translate", tokens: usage, audioSeconds: null, characters: null, outcome: "ok" },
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

  it("the same call stores the meaning and the example, each only when it passes its rule (VOC-013)", async () => {
    const words = { a: word("run", "I run every day."), b: word("pick up") };
    const { d } = deps(fakeStore(words), caller("бегать", { meaning: " to move fast on foot ", example: "I run to work." }));
    await translateWord("a", d);
    expect(words.a).toMatchObject({ translation: "бегать", meaning: "to move fast on foot", example: "I run to work." });
    const bad = deps(fakeStore(words), caller("забрать", { meaning: "a".repeat(61), example: "I'll pick up you." }));
    await translateWord("b", bad.d);
    // "pick up you" contains the phrase: the grammar is the instruction's job (0346), the rule only checks the phrase.
    expect(words.b).toMatchObject({ translation: "забрать", example: "I'll pick up you." });
    expect(words.b.meaning).toBeUndefined();
  });

  it("an inflected example or the saved sentence is dropped, never stored", async () => {
    const words = { a: word("work out", "It didn't work out."), b: word("run", "I run every day.") };
    await translateWord("a", deps(fakeStore(words), caller("получиться", { example: "It worked out well." })).d);
    await translateWord("b", deps(fakeStore(words), caller("бегать", { example: "I run every day." })).d);
    expect(words.a.example).toBeUndefined();
    expect(words.b.example).toBeUndefined();
  });

  it("a learner who typed their own while the call ran keeps it", async () => {
    const words = { w: word("run") };
    const call = vi.fn(async () => {
      words.w.translation = "бегаю";
      words.w.source = "learner";
      return { parsed: { translation: "бегать", meaning: null, example: null }, model: "claude-haiku-5-5", usage: { ...usage, effort: "low", stopReason: "end_turn", fallbackRan: false } };
    }) as unknown as StructuredCaller;
    const { d } = deps(fakeStore(words), call);
    expect(await translateWord("w", d)).toEqual({ kind: "done", translation: "бегать", filled: false });
    expect(words.w).toMatchObject({ translation: "бегаю", source: "learner" });
  });
});

describe("enrichWord (VOC-013)", () => {
  it("a word from the course list: one call with its translation, both extras stored, the call in the ledger as extras", async () => {
    const words = { w: word("over the moon", "I'm over the moon.", "на седьмом небе") };
    const call = caller("на седьмом небе", { meaning: "extremely happy", example: "She was over the moon about it." });
    const { d, events } = deps(fakeStore(words), call);
    expect(await enrichWord("w", d)).toEqual({ kind: "done", meaning: true, example: true });
    expect(words.w).toMatchObject({ translation: "на седьмом небе", meaning: "extremely happy", example: "She was over the moon about it." });
    const sent = call.mock.calls[0] as unknown as [{ user: string }];
    expect(sent[0].user).toBe("<phrase>over the moon</phrase>\n<sentence>I'm over the moon.</sentence>\n<translation>на седьмом небе</translation>");
    expect(events).toEqual([expect.objectContaining({ feature: "vocab_translation", step: "extras", outcome: "ok" })]);
  });

  it("a learner's own translation never leaves: phrase and sentence only", async () => {
    const words = { w: { ...word("get rid of", null, "избавиться"), source: "learner" } };
    const call = caller("избавиться", { meaning: "to remove something you do not want" });
    await enrichWord("w", deps(fakeStore(words), call).d);
    const sent = call.mock.calls[0] as unknown as [{ user: string }];
    expect(sent[0].user).toBe("<phrase>get rid of</phrase>");
  });

  it("the answer's translation is discarded: the word keeps its own", async () => {
    const words = { w: word("fair", "That's not fair.", "честно") };
    await enrichWord("w", deps(fakeStore(words), caller("справедливо", { meaning: "right and equal" })).d);
    expect(words.w).toMatchObject({ translation: "честно", meaning: "right and equal" });
  });

  it("either switch off: no claim, no call", async () => {
    const words = { w: word("run", null, "бежать") };
    for (const [m, e] of [["off", "on"], ["on", "off"]] as const) {
      const store = fakeStore(words);
      const claim = vi.spyOn(store, "claimExtras");
      const call = caller("x");
      expect(await enrichWord("w", deps(store, call, m, e).d)).toEqual({ kind: "off" });
      expect(claim).not.toHaveBeenCalled();
      expect(call).not.toHaveBeenCalled();
    }
  });

  it("a word with no translation, or with a meaning, is not_needed", async () => {
    const words = { a: word("run"), b: { ...word("walk", null, "идти"), meaning: "to move on foot" } };
    const call = caller("x");
    const { d } = deps(fakeStore(words), call);
    expect(await enrichWord("a", d)).toEqual({ kind: "skipped", reason: "not_needed" });
    expect(await enrichWord("b", d)).toEqual({ kind: "skipped", reason: "not_needed" });
    expect(call).not.toHaveBeenCalled();
  });

  it("the cap, a failure and Cyrillic: no extras stored, the failure gives its claim back", async () => {
    const words = { a: word("run", null, "бежать"), b: word("walk", null, "идти"), c: word("скучать", null, "to miss") };
    expect(await enrichWord("a", deps(fakeStore(words, { capAfter: 0 }), caller("x")).d)).toEqual({ kind: "capped", retryAt: "2026-12-20T10:00:00Z" });
    const store = fakeStore(words);
    expect(await enrichWord("b", deps(store, caller(new AnalysisStepError("x", "llm_http_503", true))).d)).toEqual({ kind: "failed", code: "llm_http_503" });
    expect(store.claims.size).toBe(0);
    expect(words.b.extraAttempts).toBe(1);
    const call = caller("x");
    expect(await enrichWord("c", deps(fakeStore(words), call).d)).toEqual({ kind: "not_sent", reason: "cyrillic" });
    expect(call).not.toHaveBeenCalled();
  });

  it("nothing usable: not retried", async () => {
    const words = { w: word("recieve", null, "получать") };
    expect(await enrichWord("w", deps(fakeStore(words), caller("получать", { example: "I receive mail." })).d)).toEqual({ kind: "no_answer" });
    expect(words.w).toMatchObject({ extraAttempts: 3 });
    expect(words.w.example).toBeUndefined();
  });
});

describe("runTranslationSweep", () => {
  const clock = () => 0;

  it("fills every pending word once; a second run finds nothing to do", async () => {
    const words = { a: word("run"), b: word("break the ice"), c: word("fair", null, "честный") };
    const call = caller("перевод");
    const { d } = deps(fakeStore(words), call, "on", "off");
    const first = await runTranslationSweep(d, { budgetMs: 1000, now: clock });
    expect(first).toMatchObject({ listed: 2, outcomes: { done: 2 }, stoppedEarly: false });
    const second = await runTranslationSweep(d, { budgetMs: 1000, now: clock });
    expect(second).toMatchObject({ listed: 0, outcomes: { done: 0 } });
    expect(call).toHaveBeenCalledTimes(2);
  });

  it("a learner's own translation survives a later sweep", async () => {
    const words = { w: word("run") };
    const call = caller("бегать");
    const { d } = deps(fakeStore(words, { capAfter: 0 }), call, "on", "off");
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

  it("the extras pass: copies list values, fills the rest, prints before and after; a second run calls nothing (VOC-013)", async () => {
    const words = {
      listed: { ...word("break the ice", null, "растопить лёд"), listMeaning: "to make people relax" },
      a: word("run", null, "бежать"),
      b: word("walk", null, "идти"),
    };
    const call = caller("x", { meaning: "a meaning", example: null });
    const { d } = deps(fakeStore(words), call);
    const first = await runTranslationSweep(d, { budgetMs: 1000, now: clock });
    expect(first.extras).toMatchObject({ mode: "on", withoutBefore: 2, copiedFromLists: 1, listed: 2, withoutAfter: 0, outcomes: { done: 2 } });
    expect(words.listed.meaning).toBe("to make people relax");
    const second = await runTranslationSweep(d, { budgetMs: 1000, now: clock });
    expect(second.extras).toMatchObject({ withoutBefore: 0, copiedFromLists: 0, listed: 0, withoutAfter: 0 });
    expect(call).toHaveBeenCalledTimes(2);
  });

  it("VOCAB_EXTRAS_MODE off: the translations run, no extras call; the list copy still runs (no provider)", async () => {
    const words = { a: word("run"), b: { ...word("walk", null, "идти"), listMeaning: "to move on foot" } };
    const store = fakeStore(words);
    const pendingExtras = vi.spyOn(store, "pendingExtras");
    const { d } = deps(store, caller("бегать"), "on", "off");
    const out = await runTranslationSweep(d, { budgetMs: 1000, now: clock });
    expect(out).toMatchObject({ listed: 1, outcomes: { done: 1 }, extras: { mode: "off", copiedFromLists: 1, withoutBefore: null, listed: 0 } });
    expect(pendingExtras).not.toHaveBeenCalled();
    expect(words.b.meaning).toBe("to move on foot");
  });

  it("both switches off: claims purged and list values copied, nothing listed or called", async () => {
    const words = { w: { ...word("walk", null, "идти"), listMeaning: "to move on foot" } };
    const call = caller("x");
    const out = await runTranslationSweep(deps(fakeStore(words), call, "off", "off").d, { budgetMs: 1000, now: clock });
    expect(out).toMatchObject({ mode: "off", listed: 0, extras: { copiedFromLists: 1 } });
    expect(call).not.toHaveBeenCalled();
  });

  it("asks for at most its extras limit, and stops the extras pass when time runs out", async () => {
    const store = fakeStore({ a: word("run", null, "бежать"), b: word("walk", null, "идти"), c: word("jump", null, "прыгать") });
    const pendingExtras = vi.spyOn(store, "pendingExtras");
    let t = 0;
    const out = await runTranslationSweep(deps(store, caller("x", { meaning: "m" })).d, { extrasLimit: 7, budgetMs: 25, now: () => (t += 10) });
    expect(pendingExtras.mock.calls).toEqual([[7]]);
    expect(out.stoppedEarly).toBe(true);
    expect(out.extras.outcomes.done).toBeLessThan(3);
  });
});
