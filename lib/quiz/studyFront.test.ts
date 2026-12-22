import { describe, expect, it } from "vitest";
import { studySentence, studySource } from "./studyFront";

describe("studySentence — the front's lesson sentence, marked by 0336's gap rule", () => {
  it("marks the phrase as saved, keeping the sentence's own case and apostrophes", () => {
    expect(studySentence("We can check in after two.", "check in")).toEqual({ before: "We can ", hit: "check in", after: " after two." });
    expect(studySentence("Don’t Panic now", "don't panic")).toEqual({ before: "", hit: "Don’t Panic", after: " now" });
  });

  it("shows a sentence the rule cannot mark unmarked: inflected, inside a word, or there twice", () => {
    expect(studySentence("We got rid of it yesterday", "get rid of")).toEqual({ text: "We got rid of it yesterday" });
    expect(studySentence("The start of it", "art")).toEqual({ text: "The start of it" });
    expect(studySentence("A shame, a shame.", "a shame")).toEqual({ text: "A shame, a shame." });
  });

  it("is null with no sentence: the front shows the phrase alone", () => {
    expect(studySentence(null, "towel")).toBeNull();
    expect(studySentence("  ", "towel")).toBeNull();
  });
});

describe("studySource — the pill", () => {
  it("is the lesson title, else the course name, else none", () => {
    expect(studySource({ lessonTitle: "One Star", courseTitle: "Hotels" })).toBe("One Star");
    expect(studySource({ lessonTitle: null, courseTitle: "Hotels" })).toBe("Hotels");
    expect(studySource({ lessonTitle: " ", courseTitle: "Hotels" })).toBe("Hotels");
    expect(studySource({ lessonTitle: null, courseTitle: null })).toBeNull();
  });
});
