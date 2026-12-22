import { describe, expect, it } from "vitest";
import type { UsageEvent } from "../../costs/usageEvent";
import { runSpeechSweep, voiceWord, type SpeechClaim, type SpeechDeps, type SpeechFill, type SpeechWord } from "./pipeline";
import type { SpeechAnswer } from "./request";

const VOICE = "en-US-Chirp3-HD-Leda";
const PRIVATE = "private/11111111-2222-4333-8444-555555555555.mp3";
const AUDIO = Uint8Array.from([1, 2, 3, 4, 5]);

type Opts = {
  mode?: "on" | "off";
  word?: SpeechWord | null;
  existing?: string | null;
  claim?: SpeechClaim;
  answer?: SpeechAnswer;
  fills?: SpeechFill[];
  uploadFails?: boolean;
  removeFails?: boolean;
  pending?: string[];
  orphans?: string[];
};

const lessonWord: SpeechWord = { phrase: "run", phraseKey: "run", origin: "lesson_text", fitsRule: true, audioKey: null };
const typedWord: SpeechWord = { phrase: "Break the ice", phraseKey: "break the ice", origin: "typed", fitsRule: true, audioKey: null };

function build(opts: Opts = {}) {
  const calls: string[] = [];
  const usage: UsageEvent[] = [];
  const fills = [...(opts.fills ?? ["filled"])];
  const word = opts.word === undefined ? typedWord : opts.word;
  const deps: SpeechDeps = {
    mode: opts.mode ?? "on",
    voice: VOICE,
    store: {
      async word(id) {
        calls.push(`word:${id}`);
        return word;
      },
      async audioFor(key, voice) {
        calls.push(`audioFor:${key}:${voice}`);
        return opts.existing ?? null;
      },
      async claim(id) {
        calls.push(`claim:${id}`);
        return opts.claim ?? { ok: true, claimId: 7, phrase: word?.phrase ?? "x", phraseKey: word?.phraseKey ?? "x", origin: word?.origin ?? "typed" };
      },
      async fill(id, claimId, key, voice, path, bytes) {
        calls.push(`fill:${id}:${claimId}:${key}:${path}:${bytes}`);
        return fills.shift() ?? "filled";
      },
      async pending(limit) {
        calls.push(`pending:${limit}`);
        return opts.pending ?? [];
      },
      async orphans(limit) {
        calls.push(`orphans:${limit}`);
        return opts.orphans ?? [];
      },
    },
    storage: {
      async upload(path, audio) {
        calls.push(`upload:${path}:${audio.length}`);
        if (opts.uploadFails) throw new Error("storage down");
      },
      async remove(paths) {
        calls.push(`remove:${paths.join(",")}`);
        if (opts.removeFails) throw new Error("storage down");
      },
    },
    async synthesize(text) {
      calls.push(`synthesize:${text}`);
      return opts.answer ?? { ok: true, audio: AUDIO };
    },
    sharedPath: (key, voice) => `shared/${key}:${voice}.mp3`,
    newPrivatePath: () => PRIVATE,
    async recordUsage(e) {
      usage.push(e);
    },
  };
  return { deps, calls, usage };
}

describe("voiceWord", () => {
  it("off touches nothing", async () => {
    const t = build({ mode: "off" });
    expect(await voiceWord("w", t.deps)).toEqual({ kind: "off" });
    expect(t.calls).toEqual([]);
  });

  it("a typed word: claim, call, private upload, fill, ledger (characters of the phrase)", async () => {
    const t = build();
    expect(await voiceWord("w", t.deps)).toEqual({ kind: "done", path: PRIVATE });
    expect(t.calls).toEqual([
      "word:w",
      "claim:w",
      "synthesize:Break the ice",
      `upload:${PRIVATE}:5`,
      `fill:w:7:break the ice:${PRIVATE}:5`,
    ]);
    expect(t.usage).toEqual([
      { provider: "google", feature: "vocab_speech", model: VOICE, step: "synthesize", tokens: null, audioSeconds: null, characters: 13, outcome: "ok" },
    ]);
  });

  it("a typed word never reads the shared store, even if the phrase is voiced there (0332 4.4)", async () => {
    const t = build({ existing: "shared/break the ice.mp3" });
    await voiceWord("w", t.deps);
    expect(t.calls.some((c) => c.startsWith("audioFor"))).toBe(false);
  });

  it("a lesson_text word already voiced is filled from the record: no claim, no call, no ledger", async () => {
    const t = build({ word: lessonWord, existing: `shared/run:${VOICE}.mp3` });
    expect(await voiceWord("w", t.deps)).toEqual({ kind: "reused", path: `shared/run:${VOICE}.mp3` });
    expect(t.calls).toEqual(["word:w", `audioFor:run:${VOICE}`, `fill:w:null:run:shared/run:${VOICE}.mp3:null`]);
    expect(t.usage).toEqual([]);
  });

  it("a lesson_text word not yet voiced gets the shared path", async () => {
    const t = build({ word: lessonWord });
    expect(await voiceWord("w", t.deps)).toEqual({ kind: "done", path: `shared/run:${VOICE}.mp3` });
    expect(t.calls).toContain(`upload:shared/run:${VOICE}.mp3:5`);
  });

  it("a missing word, a word with a clip and a long note are skipped before any claim", async () => {
    expect(await voiceWord("w", build({ word: null }).deps)).toEqual({ kind: "skipped", reason: "not_found" });
    const voiced = build({ word: { ...typedWord, audioKey: PRIVATE } });
    expect(await voiceWord("w", voiced.deps)).toEqual({ kind: "skipped", reason: "not_needed" });
    const long = build({ word: { ...typedWord, fitsRule: false } });
    expect(await voiceWord("w", long.deps)).toEqual({ kind: "skipped", reason: "not_needed" });
    expect([...voiced.calls, ...long.calls].some((c) => c.startsWith("claim"))).toBe(false);
  });

  it("Russian is never sent", async () => {
    const t = build({ word: { ...typedWord, phrase: "привет", phraseKey: "привет" } });
    expect(await voiceWord("w", t.deps)).toEqual({ kind: "not_sent", reason: "unspeakable" });
    expect(t.calls).toEqual(["word:w"]);
  });

  it("at the cap the word is left alone, with no call", async () => {
    const t = build({ claim: { ok: false, error: "daily_cap", retryAt: "2026-12-23T10:00:00Z" } });
    expect(await voiceWord("w", t.deps)).toEqual({ kind: "capped", retryAt: "2026-12-23T10:00:00Z" });
    expect(t.calls.some((c) => c.startsWith("synthesize"))).toBe(false);
  });

  it("a refused call releases the claim and counts the attempt; nothing is uploaded or recorded", async () => {
    const t = build({ answer: { ok: false, status: 400, error: "INVALID_ARGUMENT" } });
    expect(await voiceWord("w", t.deps)).toEqual({ kind: "failed", error: "INVALID_ARGUMENT", status: 400 });
    expect(t.calls.at(-1)).toBe("fill:w:7:break the ice:null:null");
    expect(t.calls.some((c) => c.startsWith("upload"))).toBe(false);
    expect(t.usage).toEqual([]);
  });

  it("a failed upload releases the claim too", async () => {
    const t = build({ uploadFails: true });
    expect(await voiceWord("w", t.deps)).toEqual({ kind: "failed", error: "upload: storage down", status: null });
    expect(t.calls.at(-1)).toBe("fill:w:7:break the ice:null:null");
  });

  it("a word edited or deleted meanwhile: the private upload is removed at once", async () => {
    const t = build({ fills: ["stale"] });
    expect(await voiceWord("w", t.deps)).toEqual({ kind: "skipped", reason: "stale" });
    expect(t.calls.at(-1)).toBe(`remove:${PRIVATE}`);
  });

  it("a word filled meanwhile (done): the second private clip is removed", async () => {
    const t = build({ fills: ["done"] });
    expect(await voiceWord("w", t.deps)).toEqual({ kind: "skipped", reason: "not_needed" });
    expect(t.calls.at(-1)).toBe(`remove:${PRIVATE}`);
  });

  it("a stale shared upload is never removed (it is right for its phrase)", async () => {
    const t = build({ word: lessonWord, fills: ["stale"] });
    await voiceWord("w", t.deps);
    expect(t.calls.some((c) => c.startsWith("remove"))).toBe(false);
  });

  it("a failed removal is logged, not thrown: the orphan sweep is the backstop", async () => {
    const t = build({ fills: ["stale"], removeFails: true });
    expect(await voiceWord("w", t.deps)).toEqual({ kind: "skipped", reason: "stale" });
  });

  it("a refused fill (bad_path) is a failure, and its private upload is removed", async () => {
    const t = build({ fills: ["bad_path"] });
    expect(await voiceWord("w", t.deps)).toEqual({ kind: "failed", error: "bad_path", status: null });
    expect(t.calls.at(-1)).toBe(`remove:${PRIVATE}`);
  });
});

describe("runSpeechSweep", () => {
  const clock = () => {
    let t = 0;
    return () => (t += 10);
  };

  it("voices the pending words, counts Google's errors by status only, then removes orphans", async () => {
    let n = 0;
    const t = build({ pending: ["a", "b"], orphans: [PRIVATE, "shared/x.mp3"] });
    const synth = t.deps.synthesize;
    t.deps.synthesize = async (text) => (n++ === 0 ? { ok: false, status: 400, error: "INVALID_ARGUMENT" } : synth(text));
    const out = await runSpeechSweep(t.deps, { budgetMs: 10_000, now: clock() });
    expect(out).toMatchObject({ mode: "on", listed: 2, errors: { INVALID_ARGUMENT: 1 }, orphansRemoved: 1, stoppedEarly: false });
    expect(out.outcomes).toMatchObject({ failed: 1, done: 1 });
    expect(JSON.stringify(out)).not.toContain("Break the ice");
    // Only the private orphan; a shared path is never removed.
    expect(t.calls.at(-1)).toBe(`remove:${PRIVATE}`);
  });

  it("off: no word is voiced, but orphans are still removed", async () => {
    const t = build({ mode: "off", pending: ["a"], orphans: [PRIVATE] });
    const out = await runSpeechSweep(t.deps, { budgetMs: 10_000, now: clock() });
    expect(out).toMatchObject({ mode: "off", listed: 0, orphansRemoved: 1 });
    expect(t.calls.some((c) => c.startsWith("pending"))).toBe(false);
  });

  it("stops when out of time and leaves the orphans for the next night", async () => {
    const t = build({ pending: ["a", "b", "c"], orphans: [PRIVATE] });
    const out = await runSpeechSweep(t.deps, { budgetMs: 15, now: clock() });
    expect(out.stoppedEarly).toBe(true);
    expect(t.calls.some((c) => c.startsWith("orphans"))).toBe(false);
  });
});
