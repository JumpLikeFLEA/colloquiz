import { describe, expect, it } from "vitest";
import type { Offer } from "../payments/checkout";
import { packageBand } from "./band";

const eur = (amountMinor: number): Offer => ({ currency: "EUR", amountMinor });
const usd = (amountMinor: number): Offer => ({ currency: "USD", amountMinor });

// "Start Talking" after one course: three left at €20, the top-up €40.
const offers = new Map<string, Offer[]>([
  ["b", [eur(2000), usd(2200)]],
  ["c", [eur(2000), usd(2200)]],
  ["d", [eur(2000), usd(2200)]],
]);
const quote = { ownedCount: 0, left: ["b", "c", "d"], offers: [eur(4000), usd(4500)] };

describe("packageBand", () => {
  it("prices the courses left against the top-up, in the preferred currency", () => {
    expect(packageBand(quote, offers, null)).toEqual({
      currency: "EUR",
      price: { amountMinor: 4000, wasMinor: 6000, saveMinor: 2000, courses: 3 },
      courseIds: ["b", "c", "d"],
    });
    expect(packageBand(quote, offers, "USD")).toMatchObject({
      currency: "USD",
      price: { amountMinor: 4500, wasMinor: 6600, saveMinor: 2100 },
    });
  });

  it("falls back to the first offered currency when the preferred one has no top-up", () => {
    expect(packageBand({ ...quote, offers: [eur(4000)] }, offers, "USD")).toMatchObject({ currency: "EUR" });
  });

  it("hides the band with no top-up for the owned count", () => {
    expect(packageBand({ ...quote, offers: [] }, offers, null)).toBeNull();
  });

  it("hides the band when a course left has no price in that currency", () => {
    const partial = new Map(offers).set("d", [usd(2200)]);
    expect(packageBand(quote, partial, "EUR")).toBeNull();
    expect(packageBand(quote, new Map(offers).set("d", []), null)).toBeNull();
  });

  it("hides the band with nothing left or no saving", () => {
    expect(packageBand({ ...quote, left: [] }, offers, null)).toBeNull();
    expect(packageBand({ ...quote, offers: [eur(6000)] }, offers, null)).toBeNull();
  });
});
