import { describe, expect, it } from "vitest";
import { parsePaymentsMode } from "./mode";

describe("parsePaymentsMode", () => {
  it("is on only for the word on, in any case and with spaces", () => {
    expect(parsePaymentsMode("on")).toBe("on");
    expect(parsePaymentsMode(" ON ")).toBe("on");
  });

  it("fails closed: anything else, a misspelling and nothing at all are off", () => {
    for (const v of ["off", "true", "1", "yes", "onn", "", "  ", undefined, null]) {
      expect(parsePaymentsMode(v as string | undefined)).toBe("off");
    }
  });
});
