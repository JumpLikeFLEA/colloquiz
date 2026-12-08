import { describe, expect, it } from "vitest";
import { changedWords } from "./changedWords";

const marked = (q: string, c: string) =>
  changedWords(q, c)
    .filter((r) => r.changed)
    .map((r) => r.text);

describe("changedWords", () => {
  it("marks the words the correction adds or replaces", () => {
    expect(marked("I give you back", "I will give it back")).toEqual(["will", "it"]);
    expect(marked("I go", "I went")).toEqual(["went"]);
  });

  it("keeps neighbouring changes as one run", () => {
    expect(marked("I made mind", "I made up my mind")).toEqual(["up my"]);
  });

  it("ignores case and punctuation", () => {
    expect(marked("i go, yesterday", "I go yesterday.")).toEqual([]);
  });

  it("marks nothing when no word is shared", () => {
    expect(changedWords("goed", "went there")).toEqual([{ text: "went there", changed: false }]);
  });

  it("always joins back into the correction", () => {
    const c = "  I  will give it back ";
    expect(changedWords("I give back", c).map((r) => r.text).join("")).toBe(c);
  });
});
