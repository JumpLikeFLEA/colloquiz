import { describe, expect, it } from "vitest";
import { normalizeSlotAnswer } from "../items/normalizeSlotAnswer";
import {
  answer,
  buildFlight,
  currentShowing,
  DOORS_TIMELINE,
  FLIGHT_SIZE,
  firstTry,
  flightOver,
  initialFlight,
  lookAgain,
  rightDoor,
  textStep,
  translationKind,
  wrongTranslation,
  type Door,
  type Flight,
  type FlightState,
} from "./doors";
import type { TestWord } from "./test";

const word = (i: number, translation = `перевод ${i}`, phrase = `phrase ${i}`): TestWord => ({ id: `w${i}`, phrase, translation, context: null });
const words = (n: number): TestWord[] => Array.from({ length: n }, (_, i) => word(i));

/** The spec's pool (0357): two adjectives with one word, one pair of verbs, three "other" nouns. */
const HOTEL: TestWord[] = [
  ["towel", "полотенце"],
  ["key", "ключ"],
  ["check in", "заселиться"],
  ["check out", "выселиться"],
  ["loud", "громкий"],
  ["dirty", "грязный"],
  ["clean", "чистый"],
  ["a shame", "жаль"],
].map(([phrase, translation], i) => ({ id: `h${i}`, phrase, translation, context: null }));
const hotel = (phrase: string) => HOTEL.find((w) => w.phrase === phrase)!;

const SEEDS = Array.from({ length: 60 }, (_, i) => `doors:all:2026-12-24:${i}`);

describe("buildFlight", () => {
  it("returns null under six pool words, counting distinct translations", () => {
    expect(buildFlight(words(5), "s")).toBeNull();
    expect(buildFlight([...words(5), word(9, " Перевод 0.")], "s")).toBeNull();
    const f = buildFlight(words(6), "s");
    expect(f).not.toBeNull();
    expect(f!.words).toHaveLength(FLIGHT_SIZE);
  });

  it("gives the same flight for the same words and seed", () => {
    expect(buildFlight(words(12), "doors:all:2026-12-24:0")).toEqual(buildFlight(words(12), "doors:all:2026-12-24:0"));
  });

  it("gives another order for another attempt", () => {
    const orders = new Set(SEEDS.map((s) => buildFlight(words(6), s)!.words.map((w) => w.id).join()));
    expect(orders.size).toBeGreaterThan(20);
    const a = buildFlight(words(12), "doors:all:2026-12-24:0")!.words.map((w) => w.id).join();
    const b = buildFlight(words(12), "doors:all:2026-12-24:1")!.words.map((w) => w.id).join();
    expect(a).not.toBe(b);
  });

  it("takes six different words, each with a wrong translation from another word", () => {
    for (const s of SEEDS) {
      const f = buildFlight(words(9), s)!;
      expect(new Set(f.words.map((w) => w.id)).size).toBe(FLIGHT_SIZE);
      for (const w of f.words) expect(words(9).some((o) => o.id !== w.id && o.translation === w.wrong)).toBe(true);
    }
  });

  it("never offers a wrong translation equal to the right one after normalizeSlotAnswer", () => {
    // Near-duplicates: testPool keeps one of each, and the rest of the pool is all that is offered.
    const pool = [...words(6), word(20, "ПЕРЕВОД 1!"), word(21, "  перевод   2 "), word(22, "перевод 3.")];
    let checked = 0;
    for (const s of SEEDS) {
      for (const w of buildFlight(pool, s)!.words) {
        expect(normalizeSlotAnswer(w.wrong)).not.toBe(normalizeSlotAnswer(w.translation));
        checked++;
      }
    }
    expect(checked).toBe(SEEDS.length * FLIGHT_SIZE);
  });
});

describe("translationKind", () => {
  it.each([
    ["заселиться", "verb"],
    ["выселиться", "verb"],
    ["ждать", "verb"],
    ["идти", "verb"],
    ["печь", "verb"],
    ["улыбнись", "other"],
    ["громкий", "adjective"],
    ["грязный", "adjective"],
    ["другой", "adjective"],
    ["полотенце", "other"],
    ["ключ", "other"],
    ["жаль", "other"],
    ["поехал", "other"],
    ["Да ладно!", "other"],
    ["с нетерпением ждать", "verb"],
  ] as const)("%s is %s", (t, kind) => {
    expect(translationKind(t)).toBe(kind);
  });
});

describe("wrongTranslation", () => {
  it("gives громкий an adjective, заселиться выселиться, and полотенце neither a verb nor an adjective", () => {
    const loud = new Set<string>();
    const towel = new Set<string>();
    for (const s of SEEDS) {
      const l = wrongTranslation(hotel("loud"), HOTEL, s);
      expect(["грязный", "чистый"]).toContain(l);
      loud.add(l!);
      expect(wrongTranslation(hotel("check in"), HOTEL, s)).toBe("выселиться");
      const t = wrongTranslation(hotel("towel"), HOTEL, s)!;
      expect(["verb", "adjective"]).not.toContain(translationKind(t));
      expect(t).not.toBe("полотенце");
      towel.add(t);
    }
    // The seed decides within the best rank: both adjectives occur, and both "other" nouns.
    expect(loud).toEqual(new Set(["грязный", "чистый"]));
    expect(towel).toEqual(new Set(["ключ", "жаль"]));
  });

  it("falls back to the same kind, then to anything", () => {
    const pool = [word(1, "громкий"), word(2, "очень грязный"), word(3, "ключ")];
    expect(wrongTranslation(pool[0], pool, "s")).toBe("очень грязный");
    const noAdj = [word(1, "громкий"), word(3, "ключ")];
    expect(wrongTranslation(noAdj[0], noAdj, "s")).toBe("ключ");
  });

  it("is fixed for a seed, and null with nothing else in the pool", () => {
    expect(wrongTranslation(hotel("key"), HOTEL, "x")).toBe(wrongTranslation(hotel("key"), HOTEL, "x"));
    expect(wrongTranslation(word(1), [word(1), word(2, "Перевод 1")], "s")).toBeNull();
  });
});

describe("rightDoor", () => {
  it("is fixed for a (seed, word, showing), and both doors occur", () => {
    const sides = new Set<Door>();
    for (const s of SEEDS) {
      for (let showing = 0; showing < 3; showing++) {
        const d = rightDoor(s, "w1", showing);
        expect(rightDoor(s, "w1", showing)).toBe(d);
        expect([0, 1]).toContain(d);
        sides.add(d);
      }
    }
    expect(sides).toEqual(new Set([0, 1]));
  });

  it("puts the right translation behind the right door, the wrong one behind the other", () => {
    const f = buildFlight(words(8), "s")!;
    const show = currentShowing(f, initialFlight(f))!;
    expect(show.labels[show.right]).toBe(show.word.translation);
    expect(show.labels[1 - show.right]).toBe(show.word.wrong);
    expect(show.right).toBe(rightDoor("s", show.word.id, 0));
  });
});

describe("the queue", () => {
  const flight = buildFlight(words(8), "doors:all:2026-12-24:0")!;
  const go = (f: Flight, s: FlightState, right: boolean): FlightState => {
    const show = currentShowing(f, s)!;
    const door = (right ? show.right : 1 - show.right) as Door;
    const r = answer(f, s, door)!;
    expect(r.right).toBe(right);
    return r.state;
  };

  it("a right answer removes the word and adds 1; six right answers end the flight", () => {
    let s = initialFlight(flight);
    expect(s.queue).toEqual(flight.words.map((w) => w.id));
    for (let i = 0; i < FLIGHT_SIZE; i++) {
      const head = s.queue[0];
      s = go(flight, s, true);
      expect(s.queue).not.toContain(head);
      expect(s.done).toBe(i + 1);
    }
    expect(flightOver(s)).toBe(true);
    expect(firstTry(flight, s)).toBe(6);
    expect(lookAgain(flight, s)).toEqual([]);
    expect(currentShowing(flight, s)).toBeNull();
    expect(answer(flight, s, 0)).toBeNull();
  });

  it("a wrong answer sends the word to the end and adds it to missed once", () => {
    let s = initialFlight(flight);
    const [a, b] = s.queue;
    s = go(flight, s, false);
    expect(s.queue[s.queue.length - 1]).toBe(a);
    expect(s.queue).toHaveLength(FLIGHT_SIZE);
    expect(s.done).toBe(0);
    expect(s.missed).toEqual([a]);
    expect(s.shown[a]).toBe(1);
    s = go(flight, s, false);
    expect(s.missed).toEqual([a, b]);
    // Everything right until `a` is back at the head, then `a` wrong again: still missed once.
    while (s.queue[0] !== a) s = go(flight, s, true);
    s = go(flight, s, false);
    expect(s.missed).toEqual([a, b]);
    expect(s.shown[a]).toBe(2);
    while (!flightOver(s)) s = go(flight, s, true);
    expect(s.done).toBe(6);
    expect(firstTry(flight, s)).toBe(4);
    expect(lookAgain(flight, s)).toEqual([flight.words.find((w) => w.id === a)!.phrase, flight.words.find((w) => w.id === b)!.phrase]);
  });

  it("a returning word keeps its wrong translation; its door is reseeded by the showing", () => {
    let s = initialFlight(flight);
    const first = currentShowing(flight, s)!;
    s = go(flight, s, false);
    while (s.queue[0] !== first.word.id) s = go(flight, s, true);
    const again = currentShowing(flight, s)!;
    expect(again.word.wrong).toBe(first.word.wrong);
    expect(again.right).toBe(rightDoor(flight.seed, first.word.id, 1));
  });
});

describe("DOORS_TIMELINE", () => {
  it("pins the owner's times: right 0, 620, 1350 ms; wrong 520, 1900, 2520, 3300 ms; ask 60 ms after a new word", () => {
    expect(DOORS_TIMELINE).toEqual({
      right: { go: 0, in: 620, next: 1350 },
      wrong: { go: 0, back: 520, through: 1900, in: 2520, next: 3300 },
      ask: 60,
    });
  });
});

describe("textStep", () => {
  it("steps the cloud word down by length", () => {
    expect(textStep("towel", "cloud")).toBe("l");
    expect(textStep("check in", "cloud")).toBe("l");
    expect(textStep("to look forward to", "cloud")).toBe("m");
    expect(textStep("No way, it is a shame", "cloud")).toBe("m");
    expect(textStep("extraordinarily uncomfortable situations", "cloud")).toBe("xs");
  });

  it("steps a long single word down as a long phrase", () => {
    expect(textStep("uncomfortable", "cloud")).toBe("s");
    expect(textStep("extraordinarily", "cloud")).toBe("s");
    expect(textStep("incomprehensibilities", "cloud")).toBe("xs");
  });

  it("steps a door label down by length", () => {
    expect(textStep("жаль", "door")).toBe("l");
    expect(textStep("заселиться", "door")).toBe("l");
    expect(textStep("полотенце для рук", "door")).toBe("m");
    expect(textStep("крайне неудобные ситуации", "door")).toBe("m");
    expect(textStep("крайне неудобные ситуации на работе", "door")).toBe("s");
    expect(textStep("достопримечательность", "door")).toBe("xs");
    const long = "с нетерпением ждать чего-то приятного, что обязательно случится в ближайшем будущем, и радоваться ей";
    expect(long).toHaveLength(100);
    expect(textStep(long, "door")).toBe("xs");
  });
});
