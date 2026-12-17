import { describe, expect, it } from "vitest";
import { EUR_COUNTRIES, initialCurrency, preferredCurrency } from "./preferredCurrency";

// The card's table (VIS-008): printed by the test names.
const CASES: [string | null | undefined, "EUR" | "USD" | null][] = [
  ["DE", "EUR"],
  ["FR", "EUR"],
  ["NO", "EUR"],
  ["IS", "EUR"],
  ["LI", "EUR"],
  ["CH", "EUR"],
  ["de", "EUR"],
  [" PL ", "EUR"],
  ["RS", "USD"],
  ["GE", "USD"],
  ["RU", "USD"],
  ["US", "USD"],
  ["GB", "USD"],
  ["ME", "USD"],
  ["XX", null],
  ["ZZ", null],
  ["", null],
  [null, null],
  [undefined, null],
  ["DEU", null],
  ["1A", null],
];

describe("preferredCurrency", () => {
  it.each(CASES)("%j -> %j", (country, expected) => {
    expect(preferredCurrency(country)).toBe(expected);
  });

  it("covers the 27 EU members, the 3 other EEA members and Switzerland", () => {
    expect(EUR_COUNTRIES.size).toBe(31);
  });
});

describe("initialCurrency", () => {
  it("checks the preferred currency when it is offered", () => {
    expect(initialCurrency(["EUR", "USD"], "USD")).toBe("USD");
    expect(initialCurrency(["EUR", "USD"], "EUR")).toBe("EUR");
  });

  it("falls back to the first offer without a preference or when it isn't offered", () => {
    expect(initialCurrency(["EUR", "USD"], null)).toBe("EUR");
    expect(initialCurrency(["EUR"], "USD")).toBe("EUR");
    expect(initialCurrency(["USD"], "EUR")).toBe("USD");
    expect(initialCurrency([], "EUR")).toBeNull();
  });
});
