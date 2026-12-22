import { describe, expect, it } from "vitest";
import { speakable } from "./request";
import { soundState } from "./soundState";

const word = { phrase: "break the ice", fitsRule: true, audioKey: null as string | null };

describe("soundState", () => {
  it("a word with a clip plays", () => {
    expect(soundState({ ...word, audioKey: "shared/a.mp3" })).toBe("play");
  });

  it("a word that could be voiced and is not yet says so", () => {
    expect(soundState(word)).toBe("none");
  });

  it("a long own note and a Russian phrase are never voiced, so show neither", () => {
    expect(soundState({ ...word, fitsRule: false })).toBe("hidden");
    expect(soundState({ ...word, phrase: "привет" })).toBe("hidden");
    expect(soundState({ ...word, phrase: "  " })).toBe("hidden");
  });

  it("agrees with the pipeline's speakable on every case", () => {
    for (const phrase of ["break the ice", "привет", "hello мир", "café", "  ", "Ёлка"]) {
      expect(soundState({ phrase, fitsRule: true, audioKey: null }) === "none").toBe(speakable(phrase));
    }
  });
});
