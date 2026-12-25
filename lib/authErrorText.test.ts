import { describe, expect, it } from "vitest";
import { authErrorText, supabaseErrorText } from "./authErrorText";

/** docs/decisions/0365 — an error kept by name, worded by the copy of the moment. */
const copy = {
  errors: { mismatch: "Mismatch", generic: "Generic" },
  supabaseErrors: { invalid_credentials: "Worded" } as Partial<Record<string, string>>,
};

describe("supabaseErrorText", () => {
  it("words a code the copy lists", () => {
    expect(supabaseErrorText({ code: "invalid_credentials", text: "raw" }, copy.supabaseErrors)).toBe("Worded");
  });

  it("shows Supabase's text for an unknown code, no code, an inherited key or an empty map", () => {
    expect(supabaseErrorText({ code: "weak_password", text: "raw" }, copy.supabaseErrors)).toBe("raw");
    expect(supabaseErrorText({ code: undefined, text: "raw" }, copy.supabaseErrors)).toBe("raw");
    expect(supabaseErrorText({ code: "toString", text: "raw" }, copy.supabaseErrors)).toBe("raw");
    expect(supabaseErrorText({ code: "hasOwnProperty", text: "raw" }, {})).toBe("raw");
  });
});

describe("authErrorText", () => {
  it("an own key reads the copy's line", () => {
    expect(authErrorText({ key: "mismatch" }, copy)).toBe("Mismatch");
  });

  it("a Supabase error goes through the code map", () => {
    expect(authErrorText({ code: "invalid_credentials", text: "raw" }, copy)).toBe("Worded");
    expect(authErrorText({ code: "other", text: "raw" }, copy)).toBe("raw");
  });
});
