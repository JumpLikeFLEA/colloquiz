import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { LISTENS_STORAGE_KEY, readAnonListens, recordAnonListen, type ListensStorageBackend } from "./anonListens";
import { recordLessonListen, uploadPendingListens } from "./lessonListen";

function fakeSupabase(opts: { session: object | null; rpc?: (args: { p_block_id: string }) => { data: unknown; error: unknown } }) {
  const rpc = vi.fn(async (_name: string, args: { p_block_id: string }) =>
    opts.rpc ? opts.rpc(args) : { data: { ok: true }, error: null },
  );
  const client = {
    auth: { getSession: vi.fn().mockResolvedValue({ data: { session: opts.session } }) },
    rpc,
  };
  return client as unknown as SupabaseClient & { rpc: typeof rpc };
}

function memoryBackend(): ListensStorageBackend {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, v) => void values.set(key, v),
  };
}

describe("recordLessonListen", () => {
  it("records a signed-in listen, keyed by version and block", async () => {
    const supabase = fakeSupabase({ session: { user: {} } });
    await expect(recordLessonListen(supabase, "v1", "a1")).resolves.toBe("recorded");
    expect(supabase.rpc).toHaveBeenCalledWith("record_lesson_listen", { p_lesson_version_id: "v1", p_block_id: "a1" });
  });

  it("counts a repeat as recorded", async () => {
    const supabase = fakeSupabase({ session: { user: {} }, rpc: () => ({ data: { ok: true, already: true }, error: null }) });
    await expect(recordLessonListen(supabase, "v1", "a1")).resolves.toBe("recorded");
  });

  it("makes no call without a version, a block, or a session", async () => {
    const supabase = fakeSupabase({ session: { user: {} } });
    await expect(recordLessonListen(supabase, "", "a1")).resolves.toBe("skipped");
    await expect(recordLessonListen(supabase, "v1", "")).resolves.toBe("skipped");
    const anon = fakeSupabase({ session: null });
    await expect(recordLessonListen(anon, "v1", "a1")).resolves.toBe("no-session");
    expect(supabase.rpc).not.toHaveBeenCalled();
    expect(anon.rpc).not.toHaveBeenCalled();
  });

  it("reports a refusal without throwing, and throws on a transport error", async () => {
    const refused = fakeSupabase({ session: { user: {} }, rpc: () => ({ data: { ok: false, error: "not_audio" }, error: null }) });
    await expect(recordLessonListen(refused, "v1", "p1")).resolves.toBe("refused");
    const broken = fakeSupabase({ session: { user: {} }, rpc: () => ({ data: null, error: { message: "boom" } }) });
    await expect(recordLessonListen(broken, "v1", "a1")).rejects.toThrow("boom");
  });
});

describe("uploadPendingListens", () => {
  it("sends every stored listen and empties the store, refusals included", async () => {
    const backend = memoryBackend();
    recordAnonListen("v1", "a1", backend);
    recordAnonListen("v1", "p1", backend);
    const supabase = fakeSupabase({
      session: { user: {} },
      rpc: ({ p_block_id }) => ({ data: p_block_id === "p1" ? { ok: false, error: "not_audio" } : { ok: true }, error: null }),
    });
    await expect(uploadPendingListens(supabase, backend)).resolves.toEqual({ status: "uploaded", uploaded: 1 });
    expect(supabase.rpc).toHaveBeenCalledTimes(2);
    expect(readAnonListens(backend)).toEqual([]);
  });

  it("keeps the store without a session", async () => {
    const backend = memoryBackend();
    recordAnonListen("v1", "a1", backend);
    const supabase = fakeSupabase({ session: null });
    await expect(uploadPendingListens(supabase, backend)).resolves.toEqual({ status: "no-session", uploaded: 0 });
    expect(readAnonListens(backend)).toHaveLength(1);
  });

  it("does nothing with an empty store", async () => {
    const supabase = fakeSupabase({ session: { user: {} } });
    await expect(uploadPendingListens(supabase, memoryBackend())).resolves.toEqual({ status: "empty", uploaded: 0 });
    expect(supabase.auth.getSession).not.toHaveBeenCalled();
  });

  it("on a transport error, removes what was sent and keeps the rest for the next try", async () => {
    const backend = memoryBackend();
    recordAnonListen("v1", "a1", backend);
    recordAnonListen("v1", "a2", backend);
    const supabase = fakeSupabase({
      session: { user: {} },
      rpc: ({ p_block_id }) => (p_block_id === "a2" ? { data: null, error: { message: "offline" } } : { data: { ok: true }, error: null }),
    });
    await expect(uploadPendingListens(supabase, backend)).rejects.toThrow("offline");
    expect(readAnonListens(backend)).toEqual([{ lessonVersionId: "v1", blockId: "a2" }]);
    expect(backend.getItem(LISTENS_STORAGE_KEY)).not.toBeNull();
  });
});
