import { describe, expect, it } from "vitest";
import { formatPoints } from "./formatPoints";

describe("formatPoints", () => {
  it("writes a fractional point with the language's decimal mark", () => {
    expect(formatPoints(1.5, "en")).toBe("1.5");
    expect(formatPoints(1.5, "ru")).toBe("1,5");
  });

  it("keeps one decimal at most and none for a whole number", () => {
    expect(formatPoints(2, "ru")).toBe("2");
    expect(formatPoints(4 / 3, "en")).toBe("1.3");
    expect(formatPoints(4 / 3, "ru")).toBe("1,3");
  });
});
