import { describe, expect, it } from "vitest";
import { selectionPhrase } from "../notebook/selectionPhrase";
import { selectionWord } from "./selectionWord";

const word = (phrase: string) => ({ ok: true, phrase });
const over = { ok: false, reason: "over_limit" };
const empty = { ok: false, reason: "empty" };

// Each row of docs/decisions/0332 section 3's table, as selected in a lesson.
describe("selectionWord — the VOC-001 examples (0332 section 3)", () => {
  it.each([
    ["get rid of", word("get rid of")],
    ["I'd rather not", word("I'd rather not")],
    ["well-known", word("well-known")],
    ["break the ice.", word("break the ice")],
    ["I would rather not do that", over],
    ["unquestionably indistinguishable outcomes", over],
    ["избавиться от", word("избавиться от")],
    ["well — known", word("well — known")],
    ["—", empty],
  ])("%j", (text, want) => {
    expect(selectionWord({ text })).toEqual(want);
  });
});

describe("selectionWord — beside selectionPhrase", () => {
  it("extends a cut word before the rule counts it", () => {
    // "rid of" + "ge" borrowed: 3 words.
    expect(selectionWord({ text: "t rid of", before: "I ge", after: " it" })).toEqual(word("get rid of"));
  });

  it("counts the words after the extension: 5 fit, a 6th borrowed one does not", () => {
    expect(selectionWord({ text: "one two three four five" })).toEqual(word("one two three four five"));
    expect(selectionWord({ text: "ne two three four five six", before: "o" })).toEqual(over);
  });

  it("allows 40 characters and refuses 41", () => {
    const forty = "abcdefghij abcdefghij abcdefghij abcdefg";
    expect([...forty].length).toBe(40);
    expect(selectionWord({ text: forty })).toEqual(word(forty));
    expect(selectionWord({ text: forty + "h" })).toEqual(over);
  });

  it("reads selectionPhrase's own too_long (over 200) as over the limit", () => {
    expect(selectionWord({ text: "a".repeat(201) })).toEqual(over);
  });

  it("leaves selectionPhrase's return value as it was (0331 ruling 4)", () => {
    const text = "I would rather not do that";
    expect(selectionPhrase({ text })).toEqual({ ok: true, phrase: text });
  });

  it("saves Russian like anything else (0253 Decision 4)", () => {
    expect(selectionWord({ text: "«Не торопись»" })).toEqual(word("Не торопись"));
  });
});
