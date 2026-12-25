import { describe, expect, it } from "vitest";
import { greetingKind, greetingName } from "./greeting";

describe("greetingName", () => {
  it("takes the first word of the full name", () => {
    expect(greetingName("Chloe Martin", "Student")).toBe("Chloe");
    expect(greetingName("  Анна  Петрова ", null)).toBe("Анна");
  });

  it("falls back to the display name's first word", () => {
    expect(greetingName(null, "Gleb Chernov")).toBe("Gleb");
    expect(greetingName("   ", "Gleb")).toBe("Gleb");
  });

  it("skips handle_new_user's Student and the anonymised Deleted user", () => {
    expect(greetingName(null, "Student")).toBeNull();
    expect(greetingName("", " Student ")).toBeNull();
    expect(greetingName(null, "Deleted user")).toBeNull();
  });

  it("has no name with neither", () => {
    expect(greetingName(null, null)).toBeNull();
    expect(greetingName(undefined, "")).toBeNull();
  });
});

describe("greetingKind", () => {
  it("is Hi with no course and Welcome back with one", () => {
    expect(greetingKind(0)).toBe("hi");
    expect(greetingKind(1)).toBe("welcome_back");
    expect(greetingKind(4)).toBe("welcome_back");
  });
});
