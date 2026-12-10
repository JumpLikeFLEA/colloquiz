import { describe, expect, it } from "vitest";
import { canRevoke, parsePassPreview, PASS_TOKEN_PATTERN, passPath, toAccessPass } from "./accessPasses";

const row = {
  pass_id: "p1",
  contact: "a@example.com",
  note: "Reel",
  via: "link",
  state: "active",
  created_at: "2026-12-10T10:00:00Z",
  link_expires_at: "2027-01-09T10:00:00Z",
  claimed_at: "2026-12-11T10:00:00Z",
  revoked_at: null,
};

describe("toAccessPass", () => {
  it("maps a claimed link", () => {
    expect(toAccessPass(row)).toEqual({
      id: "p1",
      contact: "a@example.com",
      note: "Reel",
      via: "link",
      state: "active",
      createdAt: "2026-12-10T10:00:00Z",
      linkExpiresAt: "2027-01-09T10:00:00Z",
      claimedAt: "2026-12-11T10:00:00Z",
      revokedAt: null,
    });
  });

  it("keeps an unclaimed link's missing holder and note as null", () => {
    const pass = toAccessPass({ ...row, state: "pending", contact: null, note: null, claimed_at: null });
    expect(pass).toMatchObject({ state: "pending", contact: null, note: null, claimedAt: null });
  });

  it("throws on a state it does not know, instead of showing live access as ended", () => {
    expect(() => toAccessPass({ ...row, state: "paused" })).toThrow("paused");
  });
});

describe("canRevoke", () => {
  it("offers Revoke for a live pass and an unused link only", () => {
    const states = ["active", "pending", "expired", "revoked"] as const;
    expect(states.filter((state) => canRevoke({ state }))).toEqual(["active", "pending"]);
  });
});

describe("parsePassPreview", () => {
  it("reads each state SQL sends", () => {
    for (const state of ["pending", "claimed_by_you", "used", "expired", "revoked"] as const) {
      expect(parsePassPreview({ state, already_has_pass: false })).toEqual({ state, alreadyHasPass: false });
    }
    expect(parsePassPreview({ state: "pending", already_has_pass: true }).alreadyHasPass).toBe(true);
  });

  it("reads anything else as not_found", () => {
    for (const raw of [null, undefined, "pending", {}, { state: "active" }, { state: "not_found", already_has_pass: true }]) {
      expect(parsePassPreview(raw)).toEqual({ state: "not_found", alreadyHasPass: false });
    }
  });
});

describe("token and path", () => {
  it("accepts 32 lowercase hex characters only", () => {
    const token = "0123456789abcdef0123456789abcdef";
    expect(PASS_TOKEN_PATTERN.test(token)).toBe(true);
    expect(passPath(token)).toBe(`/pass/${token}`);
    for (const bad of ["", token.slice(1), `${token}0`, token.toUpperCase(), `${token}\n/x`]) {
      expect(PASS_TOKEN_PATTERN.test(bad), bad).toBe(false);
    }
  });
});
