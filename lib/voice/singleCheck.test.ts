import { describe, expect, it } from "vitest";
import { exerciseCheckOpen } from "./singleCheck";

// docs/decisions/0261 Decision 2, as the recorder mirrors it. The database is the authority
// (supabase/verify/114_voice_single_check.sql); this only picks the controls.
describe("exerciseCheckOpen", () => {
  it("is open before any take is checked, whatever the status", () => {
    expect(exerciseCheckOpen({ hasChecked: false, status: null })).toBe(true);
    expect(exerciseCheckOpen({ hasChecked: false, status: "done" })).toBe(true);
  });

  it("is closed while the checked take's status is unknown, in progress or done", () => {
    for (const status of [null, "pending", "transcribing", "analysing", "done", "off"] as const) {
      expect(exerciseCheckOpen({ hasChecked: true, status })).toBe(false);
    }
  });

  it("comes back once the analysis is hidden, failed, paused or absent", () => {
    for (const status of ["withdrawn", "failed", "paused", "limit", "none"] as const) {
      expect(exerciseCheckOpen({ hasChecked: true, status })).toBe(true);
    }
  });
});
