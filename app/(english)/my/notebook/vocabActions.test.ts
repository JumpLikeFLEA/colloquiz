import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
const getUser = vi.fn();
const refresh = vi.fn();
const after = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc, auth: { getUser } }) }));
vi.mock("next/cache", () => ({ refresh }));
vi.mock("next/server", () => ({ after }));

const { addFixWord, deleteWord, editWord } = await import("./vocabActions");

const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};
const ok = (over: Record<string, unknown> = {}) => ({
  data: { ok: true, existing: false, needs_translation: false, word: { id: "w1", phrase: "put things off" }, ...over },
  error: null,
});
const START = { error: null, done: 0 };

beforeEach(() => {
  vi.clearAllMocks();
  getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
});

describe("editWord", () => {
  it("sends an unchanged long phrase as it is, so a long note's note can be edited (136)", async () => {
    rpc.mockResolvedValue(ok());
    const long = "the thing my teacher said about putting things off until the very last minute.";
    const out = await editWord(START, form({ id: "w1", original: long, phrase: long, note: "n" }));
    expect(out).toEqual({ error: null, done: 1 });
    expect(rpc).toHaveBeenCalledWith("vocab_edit", { p_word: "w1", p_phrase: long, p_translation: null, p_note: "n" });
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("normalises a changed phrase and refuses one over the rule before calling SQL", async () => {
    rpc.mockResolvedValue(ok());
    await editWord(START, form({ id: "w1", original: "old", phrase: "  put things off. ", note: "", translation: "" }));
    expect(rpc).toHaveBeenCalledWith("vocab_edit", { p_word: "w1", p_phrase: "put things off", p_translation: "", p_note: "" });
    rpc.mockClear();
    const out = await editWord(START, form({ id: "w1", original: "old", phrase: "one two three four five six", note: "" }));
    expect(out).toEqual({ error: "too_many_words", done: 0 });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("sends a word that came back without a translation to the request path after the answer", async () => {
    rpc.mockResolvedValue(ok({ needs_translation: true }));
    await editWord(START, form({ id: "w1", original: "a", phrase: "b", note: "" }));
    expect(after).toHaveBeenCalledOnce();
  });

  it("answers SQL's refusal and an expired session", async () => {
    rpc.mockResolvedValue({ data: { ok: false, error: "duplicate" }, error: null });
    expect(await editWord(START, form({ id: "w1", original: "a", phrase: "b", note: "" }))).toEqual({ error: "duplicate", done: 0 });
    getUser.mockResolvedValue({ data: { user: null } });
    expect(await editWord(START, form({ id: "w1", original: "a", phrase: "b", note: "" }))).toEqual({ error: "unauthenticated", done: 0 });
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("deleteWord", () => {
  it("treats a word already gone as deleted", async () => {
    rpc.mockResolvedValue({ data: { ok: false, error: "not_found" }, error: null });
    expect(await deleteWord(START, form({ id: "w1" }))).toEqual({ error: null, done: 1 });
    expect(rpc).toHaveBeenCalledWith("vocab_delete", { p_word: "w1" });
  });
});

describe("addFixWord", () => {
  it("adds through vocab_add_from_fix with the normalised phrase", async () => {
    rpc.mockResolvedValue(ok({ existing: true }));
    expect(await addFixWord("e1", "He goes.")).toEqual({ ok: true, existing: true });
    expect(rpc).toHaveBeenCalledWith("vocab_add_from_fix", { p_entry: "e1", p_phrase: "He goes" });
  });

  it("refuses a phrase over the rule without calling SQL, and passes SQL's phrase_not_in_fix through", async () => {
    // 42 characters: the rule checks the length before the word count (0332 section 3).
    expect(await addFixWord("e1", "I need to get rid of all these old things")).toEqual({ ok: false, error: "too_long" });
    expect(await addFixWord("e1", "I do not go out much")).toEqual({ ok: false, error: "too_many_words" });
    expect(rpc).not.toHaveBeenCalled();
    rpc.mockResolvedValue({ data: { ok: false, error: "phrase_not_in_fix" }, error: null });
    expect(await addFixWord("e1", "elsewhere")).toEqual({ ok: false, error: "phrase_not_in_fix" });
  });
});
