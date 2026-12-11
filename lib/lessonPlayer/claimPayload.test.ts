import { describe, expect, it } from "vitest";
import { buildClaimPayload } from "./claimPayload";
import { PENDING_CLAIM_PAYLOAD_MAX_BYTES } from "./attemptStore";

const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length;

function attempt(i: number, response: unknown = { picked: "x".repeat(40) }) {
  return { attemptId: `att-${i}`, lessonVersionId: "v1", blockId: `p${i}`, earned: 1, possible: 1, response };
}

const listens = (n: number) => Array.from({ length: n }, (_, i) => ({ lessonVersionId: "v1", blockId: `a${i}` }));

describe("buildClaimPayload", () => {
  it("puts attempts first, then listens, in the shapes the SQL reads", () => {
    const payload = buildClaimPayload([attempt(1)], listens(1), PENDING_CLAIM_PAYLOAD_MAX_BYTES);
    expect(payload).toEqual([
      { attempt_id: "att-1", lesson_version_id: "v1", block_id: "p1", earned: 1, possible: 1, response: { picked: "x".repeat(40) } },
      { kind: "listen", lesson_version_id: "v1", block_id: "a0" },
    ]);
  });

  it("carries listens alone (a learner who only listened)", () => {
    expect(buildClaimPayload([], listens(2), PENDING_CLAIM_PAYLOAD_MAX_BYTES)).toHaveLength(2);
  });

  it("is empty with nothing to carry", () => {
    expect(buildClaimPayload([], [], PENDING_CLAIM_PAYLOAD_MAX_BYTES)).toEqual([]);
  });

  it("drops the attempts' responses before any listen", () => {
    const attempts = [attempt(1), attempt(2)];
    const full = buildClaimPayload(attempts, listens(2), 100_000);
    const cap = bytes(full) - 1;
    const payload = buildClaimPayload(attempts, listens(2), cap);
    expect(bytes(payload)).toBeLessThanOrEqual(cap);
    expect(payload.filter((e) => "kind" in e)).toHaveLength(2);
    expect(payload.filter((e) => "attempt_id" in e).every((e) => "response" in e && e.response === null)).toBe(true);
  });

  it("then drops the oldest listens, never an attempt, within the cap", () => {
    const attempts = [attempt(1, null)];
    const all = listens(400);
    const payload = buildClaimPayload(attempts, all, 2000);
    expect(bytes(payload)).toBeLessThanOrEqual(2000);
    expect(payload.filter((e) => "attempt_id" in e)).toHaveLength(1);
    const kept = payload.filter((e): e is { kind: "listen"; lesson_version_id: string; block_id: string } => "kind" in e);
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.length).toBeLessThan(400);
    expect(kept[kept.length - 1].block_id).toBe("a399");
  });

  it("fits the real cap with the store's own maximum of 500 listens", () => {
    const payload = buildClaimPayload([attempt(1)], listens(500), PENDING_CLAIM_PAYLOAD_MAX_BYTES);
    expect(bytes(payload)).toBeLessThanOrEqual(PENDING_CLAIM_PAYLOAD_MAX_BYTES);
  });
});
