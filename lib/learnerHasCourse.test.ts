import { describe, expect, it, vi } from "vitest";
import { learnerHasCourse } from "./learnerHasCourse";

type Read = { count: number | null; error: unknown } | Error;
type Reads = Partial<Record<"lesson_attempts" | "lesson_listens" | "run_enrolments" | "course_entitlements", Read>>;

const NONE: Read = { count: 0, error: null };

/** A query builder that records its filters and settles as `reads[table]` (0 rows by default). */
function fakeClient(reads: Reads) {
  const calls: { table: string; select: unknown[]; filters: unknown[][] }[] = [];
  const from = vi.fn().mockImplementation((table: keyof Reads) => {
    const call = { table, select: [] as unknown[], filters: [] as unknown[][] };
    calls.push(call);
    const r = reads[table] ?? NONE;
    const builder = {
      select: (...a: unknown[]) => ((call.select = a), builder),
      eq: (...a: unknown[]) => (call.filters.push(["eq", ...a]), builder),
      is: (...a: unknown[]) => (call.filters.push(["is", ...a]), builder),
      limit: (...a: unknown[]) => (call.filters.push(["limit", ...a]), r instanceof Error ? Promise.reject(r) : Promise.resolve(r)),
    };
    return builder;
  });
  return { client: { from } as unknown as Parameters<typeof learnerHasCourse>[0], calls };
}

describe("learnerHasCourse", () => {
  it("is false for a new account: all four reads empty", async () => {
    const f = fakeClient({});
    expect(await learnerHasCourse(f.client, "u1")).toBe(false);
    expect(f.calls.map((c) => c.table).sort()).toEqual(["course_entitlements", "lesson_attempts", "lesson_listens", "run_enrolments"]);
  });

  it.each(["lesson_attempts", "lesson_listens", "run_enrolments", "course_entitlements"] as const)(
    "is true with a row in %s alone",
    async (table) => {
      const f = fakeClient({ [table]: { count: 1, error: null } });
      expect(await learnerHasCourse(f.client, "u1")).toBe(true);
    },
  );

  it("reads only the caller's own rows, head+count, and only live enrolments", async () => {
    const f = fakeClient({});
    await learnerHasCourse(f.client, "u1");
    for (const c of f.calls) {
      expect(c.select[1]).toEqual({ head: true, count: "exact" });
      expect(c.filters).toContainEqual(["eq", "user_id", "u1"]);
    }
    expect(f.calls.find((c) => c.table === "run_enrolments")?.filters).toContainEqual(["is", "revoked_at", null]);
  });

  it("is true (send to /my, as before 0353) when a read returns an error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const f = fakeClient({ lesson_listens: { count: null, error: { message: "boom" } } });
    expect(await learnerHasCourse(f.client, "u1")).toBe(true);
  });

  it("is true when a read throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const f = fakeClient({ run_enrolments: new Error("network") });
    expect(await learnerHasCourse(f.client, "u1")).toBe(true);
  });
});
