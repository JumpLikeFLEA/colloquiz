import { describe, expect, it } from "vitest";
import { bundlePrice } from "./bundlePrice";

// The spec's prices (docs/decisions/0355): A2 courses €20, B1 €25; Start Talking €60, Sound More Natural €60.
const START_TALKING = [
  { ownedCount: 0, amountMinor: 6000 },
  { ownedCount: 1, amountMinor: 4000 },
  { ownedCount: 2, amountMinor: 2000 },
];

describe("bundlePrice", () => {
  it("one course owned: three more courses for €40 instead of €60", () => {
    expect(bundlePrice(START_TALKING, 1, [2000, 2000, 2000])).toEqual({
      amountMinor: 4000,
      wasMinor: 6000,
      saveMinor: 2000,
      courses: 3,
    });
  });

  it("nothing owned: the full package against the sum of all its courses", () => {
    expect(bundlePrice(START_TALKING, 0, [2000, 2000, 2000, 2000])).toEqual({
      amountMinor: 6000,
      wasMinor: 8000,
      saveMinor: 2000,
      courses: 4,
    });
  });

  it("Sound More Natural, one owned: two more for €35 instead of €50", () => {
    expect(bundlePrice([{ ownedCount: 1, amountMinor: 3500 }], 1, [2500, 2500])).toMatchObject({
      amountMinor: 3500,
      wasMinor: 5000,
      saveMinor: 1500,
    });
  });

  it("no offer for the learner's owned count hides the band", () => {
    expect(bundlePrice(START_TALKING, 3, [2000])).toBeNull();
  });

  it("a course without a price hides the band: the sum would be wrong", () => {
    expect(bundlePrice(START_TALKING, 1, [2000, null, 2000])).toBeNull();
  });

  it("nothing left to buy hides the band", () => {
    expect(bundlePrice(START_TALKING, 4, [])).toBeNull();
  });

  it("no saving hides the band", () => {
    expect(bundlePrice([{ ownedCount: 2, amountMinor: 4000 }], 2, [2000, 2000])).toBeNull();
    expect(bundlePrice([{ ownedCount: 2, amountMinor: 4500 }], 2, [2000, 2000])).toBeNull();
  });
});
