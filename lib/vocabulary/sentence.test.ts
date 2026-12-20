import { describe, expect, it } from "vitest";
import { lessonSentence, phraseInSentence } from "./sentence";

/** The block text and the selection's offsets, from the first occurrence of `selected`. */
function cut(text: string, selected: string) {
  const start = text.indexOf(selected);
  if (start < 0) throw new Error(`${selected} not in ${text}`);
  return lessonSentence(text, start, start + selected.length);
}

describe("lessonSentence", () => {
  it("takes the sentence the selection sits in, out of a longer block", () => {
    const text = "Phrasal verbs are everywhere. I finally got rid of my old sofa. It took a week!";
    expect(cut(text, "got rid of")).toBe("I finally got rid of my old sofa.");
  });

  it("runs across bold text: the block's text is the sentence, the tags are gone", () => {
    // <p>Когда вы избавляетесь от вещей, говорят <b>get rid of</b>: I got <b>rid</b> of it.</p>
    const text = "Когда вы избавляетесь от вещей, говорят get rid of: I got rid of it.";
    expect(cut(text, "get rid of")).toBe(text);
  });

  it("keeps the first sentence when the selection ends on its full stop", () => {
    expect(cut("Break the ice. Then talk.", "Break the ice.")).toBe("Break the ice.");
  });

  it("starts after a boundary the selection begins on", () => {
    expect(cut("Hi there. Then talk to them.", "Then talk")).toBe("Then talk to them.");
  });

  it("ends a sentence at ? ! … and a closing quote after them", () => {
    expect(cut("“How are you?” she asked. Fine.", "How are")).toBe("“How are you?”");
    expect(cut("Watch out! A car.", "Watch")).toBe("Watch out!");
    expect(cut("Well… I don't know.", "know")).toBe("I don't know.");
  });

  it("does not split at a dot inside a number", () => {
    expect(cut("It costs 3.5 euros a day.", "euros")).toBe("It costs 3.5 euros a day.");
  });

  it("ends at a line break", () => {
    expect(cut("get rid of — избавиться от\nput off — откладывать", "put off")).toBe("put off — откладывать");
  });

  it("spans every sentence the selection covers", () => {
    expect(cut("One. Two three. Four.", "One. Two")).toBe("One. Two three.");
  });

  it("collapses whitespace as stored (vocabContext)", () => {
    expect(cut("  I   finally\tgot rid of it.  ", "got rid")).toBe("I finally got rid of it.");
  });

  it("cuts a sentence over 400 characters to a window of whole words around the selection", () => {
    const words = Array.from({ length: 120 }, (_, i) => `word${i}`).join(" ");
    const text = `${words} get rid of ${words}.`;
    const got = cut(text, "get rid of");
    expect(got).not.toBeNull();
    expect([...(got as string)].length).toBeLessThanOrEqual(400);
    expect(got).toContain(" get rid of ");
    // Whole words at both ends.
    expect(got).toMatch(/^word\d+ /);
    expect(got).toMatch(/ word\d+$/);
  });

  it("is null for a block with no text", () => {
    expect(lessonSentence("   ", 0, 2)).toBeNull();
  });

  it("clamps offsets outside the text", () => {
    expect(lessonSentence("Get rid of it.", -5, 99)).toBe("Get rid of it.");
  });
});

describe("phraseInSentence — 136's strpos(_vocab_fold(context), phrase_key)", () => {
  it("finds the phrase in any case and with typographic apostrophes", () => {
    expect(phraseInSentence("I'd rather", "Well, I’d rather not.")).toBe(true);
    expect(phraseInSentence("Get Rid Of", "I got rid of it, get rid of it.")).toBe(true);
    expect(phraseInSentence("избавиться", "Как ИЗБАВИТЬСЯ от этого?")).toBe(true);
  });

  it("is false when the sentence does not hold the phrase", () => {
    expect(phraseInSentence("put off", "I finally got rid of my old sofa.")).toBe(false);
    expect(phraseInSentence("", "anything")).toBe(false);
  });
});
