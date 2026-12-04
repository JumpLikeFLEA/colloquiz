import { describe, expect, it } from "vitest";
import { splitSlotsLead } from "./slotsLead";
import { splitPromptOnGaps } from "./slotsResponse";

describe("splitSlotsLead", () => {
  it("takes the text before the first blank line as the lead", () => {
    const segments = splitPromptOnGaps(
      "Complete Danny's message to Kai.\n\nKai, where are you? I ___ standing at the café door.\nRosa ___ wearing a red dress.",
      2,
    )!;
    expect(splitSlotsLead(segments)).toEqual({
      lead: "Complete Danny's message to Kai.",
      segments: ["Kai, where are you? I ", " standing at the café door.\nRosa ", " wearing a red dress."],
    });
  });

  it("splits at the first blank line only, and drops extra blank lines after it", () => {
    expect(splitSlotsLead(["Do it.\n \n\n\nIntro line.\n\nThen I ", "."])).toEqual({
      lead: "Do it.",
      segments: ["Intro line.\n\nThen I ", "."],
    });
  });

  it("takes the first line as the lead when there is no blank line but a line break before the first gap", () => {
    const segments = splitPromptOnGaps(
      "Max and Kate argue. Complete the dialogue.\nMax: Okay, I'm with Harry. A man can't be friends with a woman he finds ___.\nKate: So you're ___ you don't find me attractive?",
      2,
    )!;
    expect(splitSlotsLead(segments)).toEqual({
      lead: "Max and Kate argue. Complete the dialogue.",
      segments: [
        "Max: Okay, I'm with Harry. A man can't be friends with a woman he finds ",
        ".\nKate: So you're ",
        " you don't find me attractive?",
      ],
    });
  });

  it("prefers the blank line over an earlier single line break", () => {
    expect(splitSlotsLead(["Read the chat.\nThen complete it.\n\nKai: I ", " here."])).toEqual({
      lead: "Read the chat.\nThen complete it.",
      segments: ["Kai: I ", " here."],
    });
  });

  it("takes the first line of a prompt that opens with dialogue (the 0287 trade-off)", () => {
    expect(splitSlotsLead(["Max: Hi.\nKate: I ", " here."])).toEqual({
      lead: "Max: Hi.",
      segments: ["Kate: I ", " here."],
    });
  });

  it("returns no lead when there is no line break before the first gap", () => {
    const segments = ["Choose: I ", " here.\n\nMore."];
    expect(splitSlotsLead(segments)).toEqual({ lead: null, segments });
  });

  it("returns no lead when only whitespace precedes a single line break", () => {
    const segments = ["  \nI ", " here."];
    expect(splitSlotsLead(segments)).toEqual({ lead: null, segments });
  });

  it("returns no lead when only whitespace precedes the blank line", () => {
    const segments = ["  \n\nI ", " here."];
    expect(splitSlotsLead(segments)).toEqual({ lead: null, segments });
  });

  it("does not look for a blank line past the first gap", () => {
    const segments = ["I ", " here.\n\nYou ", " there."];
    expect(splitSlotsLead(segments)).toEqual({ lead: null, segments });
  });
});
