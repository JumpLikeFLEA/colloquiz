import { describe, expect, it } from "vitest";
import { checkSignInHref, isCheckInProgress, readCheckPost, readCheckStatus } from "./cardRequest";

describe("readCheckPost", () => {
  it("reads a started check and an existing one", () => {
    expect(readCheckPost({ ok: true, checkId: "c1" })).toEqual({ kind: "started", checkId: "c1" });
    expect(readCheckPost({ ok: false, error: "already_checked", checkId: "c0" })).toEqual({ kind: "existing", checkId: "c0" });
  });

  it("reads the daily cap with its time, and drops a time that does not parse", () => {
    expect(readCheckPost({ ok: false, error: "daily_cap", retryAt: "2026-12-12T18:30:00.000000Z" })).toEqual({
      kind: "daily_cap",
      retryAt: "2026-12-12T18:30:00.000000Z",
    });
    expect(readCheckPost({ ok: false, error: "daily_cap", retryAt: "soon" })).toEqual({ kind: "daily_cap", retryAt: null });
    expect(readCheckPost({ ok: false, error: "daily_cap" })).toEqual({ kind: "daily_cap", retryAt: null });
  });

  it("reads off and signed out, and everything else as an error", () => {
    expect(readCheckPost({ ok: false, error: "off" })).toEqual({ kind: "off" });
    expect(readCheckPost({ ok: false, error: "unauthenticated" })).toEqual({ kind: "signed_out" });
    for (const raw of [null, "x", [], {}, { ok: true }, { ok: false, error: "already_checked" }, { ok: false, error: "lesson_not_open" }]) {
      expect(readCheckPost(raw)).toEqual({ kind: "error" });
    }
  });
});

describe("readCheckStatus", () => {
  const body = "I go home.";
  const stored = {
    v: 1,
    taskFit: "on_task",
    summary: "Clear.",
    strengths: [],
    errors: [{ quote: "I go", span: { start: 0, end: 4 }, correction: "I went", category: "grammar", explanation: "Past." }],
    mainError: 0,
    expressions: [],
    upgrades: [],
    improved: "I went home.",
    goal: "Use the past.",
    level: "A2",
  };

  it("reads the route's view back, the stored result parsing as itself", () => {
    const view = readCheckStatus({ ok: true, check: { id: "c1", status: "done", body, result: stored, headline: { lead: "Good job!", rest: "More." } } });
    expect(view).toEqual({ id: "c1", status: "done", body, result: stored, headline: { lead: "Good job!", rest: "More." } });
  });

  it("keeps the server's headline only beside a result that reads (WRITE-012)", () => {
    expect(readCheckStatus({ ok: true, check: { id: "c1", status: "done", body, result: stored } })!.headline).toBeNull();
    expect(readCheckStatus({ ok: true, check: { id: "c1", status: "pending", body, headline: { lead: "x", rest: "" } } })!.headline).toBeNull();
    expect(readCheckStatus({ ok: true, check: { id: "c1", status: "done", body, result: stored, headline: 7 } })!.headline).toBeNull();
  });

  it("is null for a refusal or a check that does not read", () => {
    expect(readCheckStatus({ ok: false, error: "not_found" })).toBeNull();
    expect(readCheckStatus({ ok: true, check: { id: "c1", status: "weird", body } })).toBeNull();
    expect(readCheckStatus(null)).toBeNull();
  });

  it("says which statuses are still in progress", () => {
    const v = (status: "pending" | "analysing" | "done" | "failed") => ({ id: "c", status, body, result: null, headline: null });
    expect([v("pending"), v("analysing"), v("done"), v("failed")].map(isCheckInProgress)).toEqual([true, true, false, false]);
  });
});

describe("checkSignInHref", () => {
  it("returns the visitor to the task's card", () => {
    expect(checkSignInHref("/courses/c/l", "writing-card-w1")).toBe("/login?next=%2Fcourses%2Fc%2Fl%23writing-card-w1");
  });
});
