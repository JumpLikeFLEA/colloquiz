import { describe, expect, it } from "vitest";
import { checkForBlock, parseStoredWritingCheck, toCheckView } from "./view";

const body = "I work as a engineer. I like <b>it</b>.";
const stored = {
  v: 1,
  taskFit: "partly",
  summary: "Nice start.",
  strengths: [{ quote: "I like  b it", note: "Good.", span: { start: 22, end: 34 } }],
  errors: [
    { quote: "wrong", correction: "x", category: "grammar", explanation: "", span: { start: 0, end: 5 } },
    { quote: "as a engineer", correction: "as an engineer", category: "grammar", explanation: "An.", span: { start: 7, end: 20 } },
  ],
  mainError: 1,
  expressions: [{ expression: "I work as", quote: "I work as", span: { start: 0, end: 9 } }],
  improved: "I work as an engineer.",
  goal: "Use an.",
  level: "A2",
};

describe("parseStoredWritingCheck", () => {
  it("keeps only items whose span cuts their quote out of the text (with < > read as spaces)", () => {
    const out = parseStoredWritingCheck(stored, body)!;
    expect(out.strengths.map((s) => s.quote)).toEqual(["I like  b it"]);
    expect(out.errors.map((e) => e.quote)).toEqual(["as a engineer"]);
    expect(out.mainError).toBe(0);
    expect(out.expressions).toHaveLength(1);
    expect(out).toMatchObject({ taskFit: "partly", improved: "I work as an engineer.", goal: "Use an.", level: "A2" });
  });

  it("drops a span outside the text or not an integer pair", () => {
    const bad = { ...stored, errors: [{ ...stored.errors[1], span: { start: 7, end: 999 } }, { ...stored.errors[1], span: { start: "7", end: 20 } }] };
    expect(parseStoredWritingCheck(bad, body)!.errors).toEqual([]);
  });

  it("reads an unknown category as other and an unknown level as null", () => {
    const out = parseStoredWritingCheck({ ...stored, errors: [{ ...stored.errors[1], category: "spelling" }], level: "C2" }, body)!;
    expect(out.errors[0].category).toBe("other");
    expect(out.level).toBeNull();
  });

  it("is null for anything that is not a version-1 result with a task fit and a summary", () => {
    expect(parseStoredWritingCheck(null, body)).toBeNull();
    expect(parseStoredWritingCheck({ ...stored, v: 2 }, body)).toBeNull();
    expect(parseStoredWritingCheck({ ...stored, taskFit: "maybe" }, body)).toBeNull();
    expect(parseStoredWritingCheck({ ...stored, summary: 3 }, body)).toBeNull();
  });
});

describe("parseStoredWritingCheck — upgrades (check-v2)", () => {
  it("reads a check-v1 result, which has no upgrades, as an empty list", () => {
    expect(parseStoredWritingCheck(stored, body)!.upgrades).toEqual([]);
  });

  it("keeps an upgrade whose span cuts its quote, and drops one that does not or lacks a field", () => {
    const upgrades = [
      { quote: "I work as", better: "I'm", note: "You can also say this.", span: { start: 0, end: 9 } },
      { quote: "I work as", better: "I'm", note: "Off by one.", span: { start: 1, end: 10 } },
      { quote: "I work as", better: "", note: "No better.", span: { start: 0, end: 9 } },
    ];
    expect(parseStoredWritingCheck({ ...stored, upgrades }, body)!.upgrades).toEqual([upgrades[0]]);
  });
});

describe("toCheckView and checkForBlock", () => {
  const row = (over: Record<string, unknown>) => ({ id: "c1", block_id: "w1", status: "done", body, result: stored, created_at: "2026-12-12T10:00:00Z", ...over });

  it("gives a result only for a done row", () => {
    expect(toCheckView(row({}))!.result).not.toBeNull();
    expect(toCheckView(row({ status: "pending" }))).toEqual({ id: "c1", status: "pending", body, result: null, headline: null });
    expect(toCheckView(row({ status: "weird" }))).toBeNull();
    expect(toCheckView(null)).toBeNull();
  });

  it("shows the live check of the block, else its newest failure, else nothing", () => {
    const rows = [
      row({ id: "f-old", status: "failed", created_at: "2026-12-12T08:00:00Z" }),
      row({ id: "live", status: "analysing", created_at: "2026-12-12T09:00:00Z" }),
      row({ id: "f-new", status: "failed", created_at: "2026-12-12T11:00:00Z" }),
      row({ id: "other", block_id: "w2" }),
    ];
    expect(checkForBlock(rows, "w1")!.id).toBe("live");
    expect(checkForBlock(rows.filter((r) => r.id !== "live"), "w1")!.id).toBe("f-new");
    expect(checkForBlock(rows, "w9")).toBeNull();
  });
});
