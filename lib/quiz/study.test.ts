import { describe, expect, it } from "vitest";
import { answer, boxAfter, flip, seededOrder, startStudy, studyDeck, type StudyCard, type StudyState } from "./study";

const w = (id: string, box = 0, translation: string | null = `t-${id}`) => ({ id, phrase: `p-${id}`, translation, box });
const ids = (cs: readonly StudyCard[]) => cs.map((c) => c.id);
const play = (s: StudyState, known: boolean) => answer(flip(s), known, "seed");

describe("studyDeck", () => {
  it("plays the words still being learned, and not the known ones", () => {
    const deck = studyDeck([w("a", 0), w("b", 1), w("c", 3), w("d", 0)], { again: false, seed: "s" });
    expect(ids(deck).sort()).toEqual(["a", "d"]);
  });

  it("plays every word on Study again", () => {
    const deck = studyDeck([w("a", 0), w("b", 1), w("c", 3)], { again: true, seed: "s" });
    expect(ids(deck).sort()).toEqual(["a", "b", "c"]);
  });

  it("leaves out a word with no translation", () => {
    expect(studyDeck([w("a", 0, null), w("b", 0, "  "), w("c")], { again: true, seed: "s" }).map((c) => c.id)).toEqual(["c"]);
  });

  it("is the same order on a reload and the same relative order once a card has left", () => {
    const words = ["a", "b", "c", "d", "e", "f"].map((id) => w(id));
    const full = ids(studyDeck(words, { again: false, seed: "2026-12-21" }));
    expect(ids(studyDeck(words, { again: false, seed: "2026-12-21" }))).toEqual(full);
    const without = ids(studyDeck(words.filter((x) => x.id !== full[2]), { again: false, seed: "2026-12-21" }));
    expect(without).toEqual(full.filter((x) => x !== full[2]));
  });

  it("a different seed gives a different order (six cards: the odds of a tie are negligible)", () => {
    const cards = ["a", "b", "c", "d", "e", "f", "g", "h"].map((id) => ({ id }));
    expect(seededOrder(cards, "x").map((c) => c.id)).not.toEqual(seededOrder(cards, "y").map((c) => c.id));
  });
});

describe("boxAfter", () => {
  it("sets 0 for Still learning and leaves a higher box for Know it", () => {
    expect(boxAfter(false, 3)).toBe(0);
    expect(boxAfter(true, 0)).toBe(1);
    expect(boxAfter(true, 4)).toBe(4);
  });
});

describe("the round machine", () => {
  const deck = (...xs: string[]) => xs.map((id) => ({ id, phrase: `p-${id}`, translation: `t-${id}`, box: 0 }));

  it("only answers after the card is flipped", () => {
    const s = startStudy(deck("a", "b"));
    expect(answer(s, true, "seed")).toBe(s);
    expect(flip(s).flipped).toBe(true);
  });

  it("a known card leaves; the last known card ends the session", () => {
    let s = startStudy(deck("a", "b"));
    s = play(s, true);
    expect(ids(s.queue)).toEqual(["b"]);
    expect(s.flipped).toBe(false);
    s = play(s, true);
    expect(s.done).toBe(true);
    expect(s.known).toBe(2);
  });

  it("the cards still being learned come back in the next round, until all are known", () => {
    let s = startStudy(deck("a", "b", "c"));
    s = play(s, false); // a
    s = play(s, true); // b
    s = play(s, false); // c
    expect(s.round).toBe(2);
    expect(s.roundSize).toBe(2);
    expect(ids(s.queue).sort()).toEqual(["a", "c"]);
    expect(s.done).toBe(false);
    s = play(s, true);
    s = play(s, false);
    expect(s.round).toBe(3);
    expect(s.queue).toHaveLength(1);
    s = play(s, true);
    expect(s.done).toBe(true);
    expect(s.known).toBe(3);
    expect(s.size).toBe(3);
  });

  it("an empty deck is done at once", () => {
    expect(startStudy([]).done).toBe(true);
  });

  it("does nothing once done", () => {
    const s = play(startStudy(deck("a")), true);
    expect(flip(s)).toBe(s);
    expect(answer(s, true, "seed")).toBe(s);
  });
});
